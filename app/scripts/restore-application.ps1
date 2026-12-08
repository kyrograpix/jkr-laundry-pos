param(
    [string]$ZipPath,
    [switch]$ConfirmRestore,
    [switch]$ValidateOnly
)

$ErrorActionPreference = 'Stop'


Add-Type -AssemblyName System.IO.Compression.FileSystem
Add-Type -AssemblyName System.Windows.Forms

$zip = $null
$dialog = $null
$tempFolder = $null
$rollbackFolder = $null
$restoreStarted = $false
$projectRoot = Split-Path -Parent $PSScriptRoot

$items = @(
    'src',
    'public',
    'scripts',
    'package.json',
    'package-lock.json',
    'index.html',
    'vite.config.ts',
    'tsconfig.json',
    'tsconfig.app.json',
    'tsconfig.node.json',
    'eslint.config.js',
    '.gitignore',
    'README.md'
)

try {
    Write-Host ""
    Write-Host "KYRO GRAPIX POS - APPLICATION RESTORE" -ForegroundColor Cyan
    Write-Host "=====================================" -ForegroundColor Cyan

    if ([string]::IsNullOrWhiteSpace($ZipPath)) {
    $dialog = New-Object System.Windows.Forms.OpenFileDialog
    $dialog.Title = "Select KYRO GRAPIX Application Backup"
    $dialog.Filter = "Application Backup (*.zip)|*.zip"

    if ($dialog.ShowDialog() -ne [System.Windows.Forms.DialogResult]::OK) {
        Write-Host "Restore cancelled." -ForegroundColor Yellow
        exit 0
    }

    $zipPath = $dialog.FileName
}
else {
    $zipPath = [System.IO.Path]::GetFullPath($ZipPath)
}

if (-not (Test-Path -LiteralPath $zipPath -PathType Leaf)) {
    throw "Selected application ZIP file was not found."
}

    Write-Host "SELECTED BACKUP: $zipPath"
    Write-Host "VALIDATING BACKUP..." -ForegroundColor Yellow

    $zip = [System.IO.Compression.ZipFile]::OpenRead($zipPath)

    $entryNames = @($zip.Entries | ForEach-Object {
        $_.FullName.Replace('\', '/')
    })

    foreach ($entry in $zip.Entries) {
        if ($entry.FullName -match '(^/|^[A-Za-z]:|(^|/)\.\.(/|$))') {
            throw "Unsafe ZIP path detected: $($entry.FullName)"
        }
    }

    $manifestEntry = $zip.Entries |
        Where-Object { $_.FullName -eq 'backup-manifest.json' } |
        Select-Object -First 1

    if (-not $manifestEntry) {
        throw "Backup manifest is missing."
    }

    $reader = New-Object System.IO.StreamReader($manifestEntry.Open())

    try {
        $manifest = $reader.ReadToEnd() | ConvertFrom-Json
    }
    finally {
        $reader.Dispose()
    }

    if ($manifest.appName -ne 'KYRO GRAPIX POS') {
        throw "Invalid application name."
    }

    if ($manifest.backupType -ne 'APPLICATION') {
        throw "Invalid backup type."
    }

    if ($manifest.backupFormatVersion -ne 1) {
        throw "Unsupported backup format."
    }

    if ($manifest.databaseIncluded -ne $false) {
        throw "Database must not be included."
    }

    if ([string]::IsNullOrWhiteSpace($manifest.appVersion)) {
        throw "Application version is missing."
    }

    foreach ($item in $manifest.requiredItems) {
        if ($item -notin $items) {
            throw "Unexpected required item in manifest: $item"
        }
        if (-not $manifest.requiredItems) {
    throw "Required items list is missing from manifest."
}

$manifestItems = @($manifest.requiredItems)

if ($manifestItems.Count -ne $items.Count) {
    throw "Application backup is incomplete. Required items list does not match."
}

foreach ($requiredItem in $items) {
    if ($requiredItem -notin $manifestItems) {
        throw "Required application item is missing from manifest: $requiredItem"
    }
}

if (($manifestItems | Select-Object -Unique).Count -ne $manifestItems.Count) {
    throw "Duplicate items detected in backup manifest."
}

        if ($item -in @('src', 'public', 'scripts')) {
            $found = $entryNames |
                Where-Object { $_.StartsWith("$item/") } |
                Select-Object -First 1
        }
        else {
            $found = $entryNames |
                Where-Object { $_ -eq $item } |
                Select-Object -First 1
        }

        if (-not $found) {
            throw "Required item is missing: $item"
        }
    }

    $packageEntry = $zip.Entries |
        Where-Object { $_.FullName -eq 'package.json' } |
        Select-Object -First 1

    $packageReader = New-Object System.IO.StreamReader($packageEntry.Open())

    try {
        $package = $packageReader.ReadToEnd() | ConvertFrom-Json
    }
    finally {
        $packageReader.Dispose()
    }

    if ($package.version -ne $manifest.appVersion) {
        throw "Application version mismatch."
    }

    $databaseEntries = $entryNames |
        Where-Object {
            $_ -match '(?i)\.(db|sqlite|sqlite3)$'
        }

    if ($databaseEntries) {
        throw "Database files detected in application backup."
    }

    $zip.Dispose()
    $zip = $null
    if ($ValidateOnly) {
    Write-Host ""
    Write-Host "APPLICATION UPDATE PACKAGE VALIDATION PASSED!" -ForegroundColor Green
    Write-Host "APP VERSION: $($manifest.appVersion)"
    Write-Host "DATABASE: NOT INCLUDED"
    exit 0
}
    Write-Host ""
    Write-Host "BACKUP VALIDATION PASSED!" -ForegroundColor Green
    Write-Host "APP VERSION: $($manifest.appVersion)"
    Write-Host "DATABASE: NOT INCLUDED"

    Write-Host ""
    Write-Host "TARGET PROJECT: $projectRoot" -ForegroundColor Cyan

    if ($ConfirmRestore) {
    Write-Host "RESTORE CONFIRMED THROUGH KYRO GRAPIX POS." -ForegroundColor Green
}
else {
    $confirmation = Read-Host "Type RESTORE to continue"

    if ($confirmation -cne 'RESTORE') {
        Write-Host "Restore cancelled. No files changed." -ForegroundColor Yellow
        exit 0
    }
}

    $backupFolder = Join-Path $projectRoot 'application-backups'
    New-Item -ItemType Directory -Path $backupFolder -Force | Out-Null

    $dateStamp = Get-Date -Format 'yyyy-MM-dd_HHmmss'

    $safetyZip = Join-Path $backupFolder "KYRO_GRAPIX_POS_SAFETY_APP_BACKUP_$dateStamp.zip"

    $existingPaths = @()

    foreach ($item in $items) {
        $path = Join-Path $projectRoot $item

        if (Test-Path $path) {
            $existingPaths += $path
        }
    }

    if (-not $existingPaths) {
        throw "No existing application files found."
    }

    Write-Host ""
    Write-Host "CREATING SAFETY BACKUP..." -ForegroundColor Yellow

    Compress-Archive `
        -Path $existingPaths `
        -DestinationPath $safetyZip `
        -CompressionLevel Optimal `
        -Force

    if (-not (Test-Path $safetyZip)) {
        throw "Safety backup creation failed."
    }

    Write-Host "SAFETY BACKUP CREATED: $safetyZip" -ForegroundColor Green

    # Create rollback copy of current application
    $rollbackFolder = Join-Path $backupFolder "_rollback_$dateStamp"

    New-Item -ItemType Directory -Path $rollbackFolder -Force | Out-Null

    foreach ($item in $items) {
        $source = Join-Path $projectRoot $item

        if (Test-Path $source) {
            Copy-Item -Path $source `
                -Destination $rollbackFolder `
                -Recurse -Force
        }
    }

    # Extract backup to temporary location
    $tempFolder = Join-Path $env:TEMP "KYRO_GRAPIX_RESTORE_$dateStamp"

    New-Item -ItemType Directory -Path $tempFolder -Force | Out-Null

    [System.IO.Compression.ZipFile]::ExtractToDirectory(
        $zipPath,
        $tempFolder
    )

    # Begin controlled replacement
    $restoreStarted = $true

    foreach ($item in $items) {
    $source = Join-Path $tempFolder $item
    $target = Join-Path $projectRoot $item

    if (Test-Path $source) {

        if ($item -in @('src', 'public')) {

            if (Test-Path $target) {
                Remove-Item $target -Recurse -Force
            }

            Copy-Item -Path $source `
                -Destination $target `
                -Recurse -Force
        }
        elseif ($item -eq 'scripts') {

            New-Item -ItemType Directory `
                -Path $target -Force | Out-Null

            Get-ChildItem -Path $source -Force |
                Copy-Item -Destination $target -Recurse -Force
        }
        else {
            Copy-Item -Path $source `
                -Destination $target `
                -Force
        }
    }
}

    Write-Host ""
    Write-Host "APPLICATION RESTORE COMPLETED!" -ForegroundColor Green
    Write-Host "RESTORED VERSION: $($manifest.appVersion)"
    Write-Host "SAFETY BACKUP: $safetyZip"
    Write-Host "DATABASE: NOT MODIFIED"

    $restoreStarted = $false
}
catch {
    Write-Host ""
    Write-Host "APPLICATION RESTORE FAILED!" -ForegroundColor Red
    Write-Host $_.Exception.Message -ForegroundColor Red

    if ($restoreStarted -and $rollbackFolder -and (Test-Path $rollbackFolder)) {
        Write-Host ""
        Write-Host "ATTEMPTING AUTOMATIC ROLLBACK..." -ForegroundColor Yellow

        try {
            foreach ($item in $items) {
                $target = Join-Path $projectRoot $item
                $saved = Join-Path $rollbackFolder $item

                if (Test-Path $target) {
                    Remove-Item $target -Recurse -Force
                }

                if (Test-Path $saved) {
                    Copy-Item -Path $saved `
                        -Destination $target `
                        -Recurse -Force
                }
            }

            Write-Host "AUTOMATIC ROLLBACK COMPLETED!" -ForegroundColor Green
            Write-Host "PREVIOUS APPLICATION FILES RESTORED."
        $restoreStarted = $false
        }
        catch {
            Write-Host "AUTOMATIC ROLLBACK ALSO FAILED!" -ForegroundColor Red
            Write-Host $_.Exception.Message -ForegroundColor Red
            Write-Host "KEEP THE SAFETY ZIP FOR MANUAL RECOVERY." -ForegroundColor Yellow
        }
    }
        exit 1
}
finally {
    if ($zip) {
        $zip.Dispose()
    }

    if ($dialog) {
        $dialog.Dispose()
    }

    if ($tempFolder -and (Test-Path $tempFolder)) {
        Remove-Item $tempFolder -Recurse -Force
    }

    if ($rollbackFolder -and (Test-Path $rollbackFolder) -and (-not $restoreStarted)) {
    Remove-Item $rollbackFolder -Recurse -Force
}
}