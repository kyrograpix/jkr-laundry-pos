
param(
    [Parameter(Mandatory = $true)]
    [string]$ZipPath,

    [Parameter(Mandatory = $true)]
    [string]$PortableRoot,

    [switch]$ConfirmRestore
)

$ErrorActionPreference = "Stop"

$stage = $null
$rollbackPath = $null
$backupPath = $null
$replacementStarted = $false
$installationVerified = $false

function Get-TreeInventory {
    param([string]$Folder)

    $root = (Resolve-Path -LiteralPath $Folder).Path.TrimEnd('\')

    $files = @(
        Get-ChildItem -LiteralPath $root -File -Recurse |
        ForEach-Object {
            [PSCustomObject]@{
                RelativePath = $_.FullName.Substring($root.Length).TrimStart('\')
                Length = $_.Length
                Hash = (Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash
            }
        } |
        Sort-Object RelativePath
    )

    return $files
}

try {
    if (!$ConfirmRestore) {
        throw "Restore requires the explicit -ConfirmRestore switch."
    }

    if (!(Test-Path -LiteralPath $PortableRoot -PathType Container)) {
        throw "Portable root folder does not exist."
    }

    if (!(Test-Path -LiteralPath $ZipPath -PathType Leaf)) {
        throw "Update ZIP file does not exist."
    }

    $PortableRoot = (Resolve-Path -LiteralPath $PortableRoot).Path
    $ZipPath = (Resolve-Path -LiteralPath $ZipPath).Path

    $launcher = Join-Path $PortableRoot "KyroGrapixLauncher.exe"
    $posFolder = Join-Path $PortableRoot "POS"
    $currentDist = Join-Path $posFolder "dist"
    $backupFolder = Join-Path $PortableRoot "Backups"
    $tempFolder = Join-Path $PortableRoot "Temp"
    $validator = Join-Path $PortableRoot "UpdateService\validate-portable-update.ps1"

    if (!(Test-Path -LiteralPath $launcher -PathType Leaf)) {
        throw "Portable launcher executable is missing. Wrong PortableRoot?"
    }

    if (!(Test-Path -LiteralPath $currentDist -PathType Container)) {
        throw "Current POS\dist folder is missing."
    }

    if (!(Test-Path -LiteralPath (Join-Path $currentDist "index.html") -PathType Leaf)) {
        throw "Current POS application is incomplete."
    }

    if (!(Test-Path -LiteralPath $validator -PathType Leaf)) {
        throw "Portable update validator is missing."
    }

    New-Item -ItemType Directory -Force -Path $backupFolder | Out-Null
    New-Item -ItemType Directory -Force -Path $tempFolder | Out-Null

    # STEP 1: VALIDATE UPDATE PACKAGE
    Write-Output "STEP 1: VALIDATING UPDATE PACKAGE"

    $validationOutput = & powershell.exe `
        -NoProfile `
        -NonInteractive `
        -ExecutionPolicy Bypass `
        -File $validator `
        -ZipPath $ZipPath 2>&1

    $validationExitCode = $LASTEXITCODE
    $validationText = $validationOutput -join "`n"

    if ($validationExitCode -ne 0) {
        throw "Portable update validation failed: $validationText"
    }

    if ($validationText -notmatch 'PORTABLE UPDATE VALIDATION:\s*PASSED') {
        throw "Validator did not return the expected success result."
    }

    $versionMatch = [regex]::Match(
        $validationText,
        'APP VERSION:\s*(.+)'
    )

    if (!$versionMatch.Success) {
        throw "Application version was not found in validation output."
    }

    $appVersion = $versionMatch.Groups[1].Value.Trim()

    Write-Output "APP VERSION: $appVersion"

    # STEP 2: EXTRACT TO ISOLATED STAGING FOLDER
    Write-Output "STEP 2: EXTRACTING TO STAGING"

    $id = [guid]::NewGuid().ToString("N")
    $stage = Join-Path $tempFolder "STAGE_$id"

    New-Item -ItemType Directory -Path $stage | Out-Null

    Expand-Archive -LiteralPath $ZipPath -DestinationPath $stage -Force

    $stagedDist = Join-Path $stage "dist"

    $requiredFiles = @(
        "index.html",
        "favicon.svg",
        "icons.svg",
        "kyro-grapix-logo.png"
    )

    foreach ($file in $requiredFiles) {
        $stagedFile = Join-Path $stagedDist $file

        if (!(Test-Path -LiteralPath $stagedFile -PathType Leaf)) {
            throw "Staged application is incomplete. Missing: $file"
        }
    }

    $assetFiles = @(
        Get-ChildItem -LiteralPath (Join-Path $stagedDist "assets") `
            -File -Recurse -ErrorAction Stop
    )

    if ($assetFiles.Count -eq 0) {
        throw "Staged production assets are missing."
    }

    # STEP 3: CREATE AND VERIFY PERMANENT BACKUP
    Write-Output "STEP 3: CREATING SAFETY BACKUP"

    $stamp = Get-Date -Format "yyyyMMdd_HHmmss_fff"
    $backupPath = Join-Path $backupFolder "POS_DIST_$stamp"

    Copy-Item -LiteralPath $currentDist -Destination $backupPath -Recurse

    if (!(Test-Path -LiteralPath (Join-Path $backupPath "index.html") -PathType Leaf)) {
        throw "Safety backup verification failed."
    }

    $sourceInventory = @(Get-TreeInventory -Folder $currentDist)
    $backupInventory = @(Get-TreeInventory -Folder $backupPath)

    if ($sourceInventory.Count -ne $backupInventory.Count) {
        throw "Safety backup verification failed: file count mismatch."
    }

    for ($i = 0; $i -lt $sourceInventory.Count; $i++) {
        if (
            $sourceInventory[$i].RelativePath -ne $backupInventory[$i].RelativePath -or
            $sourceInventory[$i].Length -ne $backupInventory[$i].Length -or
            $sourceInventory[$i].Hash -ne $backupInventory[$i].Hash
        ) {
            throw "Safety backup verification failed: file mismatch."
        }
    }

    Write-Output "SAFETY BACKUP VERIFIED: $backupPath"

    # STEP 4: SWAP APPLICATION FOLDERS
    Write-Output "STEP 4: INSTALLING UPDATE"

    $rollbackPath = Join-Path $tempFolder "ROLLBACK_$id"

    Move-Item -LiteralPath $currentDist -Destination $rollbackPath

    $replacementStarted = $true

    Move-Item -LiteralPath $stagedDist -Destination $currentDist

    # STEP 5: VERIFY INSTALLED APPLICATION
    Write-Output "STEP 5: VERIFYING INSTALLED APPLICATION"

    foreach ($file in $requiredFiles) {
        if (!(Test-Path -LiteralPath (Join-Path $currentDist $file) -PathType Leaf)) {
            throw "Installed application verification failed: $file"
        }
    }

    $installedAssets = @(
        Get-ChildItem -LiteralPath (Join-Path $currentDist "assets") `
            -File -Recurse -ErrorAction Stop
    )

    if ($installedAssets.Count -eq 0) {
        throw "Installed production assets are missing."
    }

    $installationVerified = $true
    $replacementStarted = $false

    Write-Output "PORTABLE UPDATE: SUCCESS"
    Write-Output "APP VERSION: $appVersion"
    Write-Output "BACKUP LOCATION: $backupPath"
    Write-Output "DATABASE INCLUDED: NO"

    # STEP 6: BEST-EFFORT ROLLBACK CLEANUP
    if ($rollbackPath -and (Test-Path -LiteralPath $rollbackPath)) {
        try {
            Remove-Item -LiteralPath $rollbackPath -Recurse -Force
            Write-Output "TEMPORARY ROLLBACK CLEANUP: COMPLETED"
            $rollbackPath = $null
        }
        catch {
            Write-Warning "Update succeeded, but temporary rollback cleanup failed."
            Write-Warning "Temporary rollback remains at: $rollbackPath"
        }
    }
}
catch {
    $originalError = $_.Exception.Message

    if (
        !$installationVerified -and
        $replacementStarted -and
        $rollbackPath -and
        (Test-Path -LiteralPath $rollbackPath)
    ) {
        try {
            Write-Output "UPDATE FAILED. RESTORING PREVIOUS APPLICATION."

            if (Test-Path -LiteralPath $currentDist) {
                Remove-Item -LiteralPath $currentDist -Recurse -Force
            }

            Move-Item -LiteralPath $rollbackPath -Destination $currentDist

            $rollbackPath = $null
            $replacementStarted = $false

            Write-Output "ROLLBACK: SUCCESS"
        }
        catch {
            throw "CRITICAL: Automatic rollback failed. Permanent backup: $backupPath. Rollback copy: $rollbackPath. Error: $($_.Exception.Message)"
        }
    }

    throw "PORTABLE UPDATE FAILED: $originalError"
}
finally {
    if ($stage -and (Test-Path -LiteralPath $stage)) {
        Remove-Item -LiteralPath $stage -Recurse -Force -ErrorAction SilentlyContinue
    }
}
