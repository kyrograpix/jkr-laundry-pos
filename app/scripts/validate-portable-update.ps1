
param(
    [Parameter(Mandatory = $true)]
    [string]$ZipPath
)

$ErrorActionPreference = 'Stop'

Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

$zip = $null

try {
    Write-Host ""
    Write-Host "KYRO GRAPIX POS - PORTABLE UPDATE VALIDATOR" -ForegroundColor Cyan
    Write-Host "============================================" -ForegroundColor Cyan

    # Resolve ZIP path
    if (!(Test-Path -LiteralPath $ZipPath -PathType Leaf)) {
        throw "Update ZIP file was not found: $ZipPath"
    }

    $ZipPath = (Resolve-Path -LiteralPath $ZipPath).Path

    Write-Host "SELECTED FILE: $ZipPath" -ForegroundColor Gray
    Write-Host "VALIDATING PORTABLE UPDATE..." -ForegroundColor Yellow

    # Open ZIP
    $zip = [System.IO.Compression.ZipFile]::OpenRead($ZipPath)

    if ($zip.Entries.Count -eq 0) {
        throw "The ZIP package is empty."
    }

    if ($zip.Entries.Count -gt 5000) {
        throw "ZIP exceeds the maximum of 5000 entries."
    }

    # Check compressed size
    $zipInfo = Get-Item -LiteralPath $ZipPath

    if ($zipInfo.Length -gt 500MB) {
        throw "ZIP file exceeds the 500 MB limit."
    }

    # Normalize and inspect entry names
    $entryNames = @()
    $seenNames = @{}
    [long]$totalUncompressedSize = 0

    foreach ($entry in $zip.Entries) {

        $originalName = $entry.FullName
        $normalizedName = $originalName.Replace('\', '/')

        if ([string]::IsNullOrWhiteSpace($normalizedName)) {
            throw "ZIP contains an empty entry name."
        }

        # Reject absolute paths and drive paths
        if (
            $normalizedName.StartsWith('/') -or
            $normalizedName -match '^[A-Za-z]:' 
        ) {
            throw "Absolute path detected: $originalName"
        }

        # Reject path traversal
        $segments = $normalizedName.Split('/')

        if ($segments -contains '..' -or $segments -contains '.') {
            throw "Unsafe ZIP path detected: $originalName"
        }

        # Reject invalid path characters
        if ($normalizedName -match '[<>:"|?*]') {
            throw "Invalid ZIP path detected: $originalName"
        }

        # Reject duplicate paths
        $duplicateKey = $normalizedName.ToLowerInvariant()

        if ($seenNames.ContainsKey($duplicateKey)) {
            throw "Duplicate ZIP entry detected: $normalizedName"
        }

        $seenNames[$duplicateKey] = $true

        # Reject symbolic links and reparse points
        $attributes = [int]$entry.ExternalAttributes
        $unixMode = ($attributes -shr 16) -band 0xF000
        $dosAttributes = $attributes -band 0xFFFF

        if (
            $unixMode -eq 0xA000 -or
            ($dosAttributes -band 0x400) -ne 0
        ) {
            throw "Symbolic link or reparse point detected: $normalizedName"
        }

        # Only manifest and dist are permitted
        if (
            $normalizedName -ne 'portable-manifest.json' -and
            $normalizedName -ne 'dist/' -and
            !$normalizedName.StartsWith('dist/')
        ) {
            throw "Unexpected file or folder in portable update: $normalizedName"
        }

        $totalUncompressedSize += [long]$entry.Length

        if ($totalUncompressedSize -gt 500MB) {
            throw "Uncompressed ZIP content exceeds 500 MB."
        }

        $entryNames += $normalizedName
    }

    # Required manifest
    $manifestEntry = $zip.Entries |
        Where-Object {
            $_.FullName.Replace('\', '/') -eq 'portable-manifest.json'
        } |
        Select-Object -First 1

    if (!$manifestEntry) {
        throw "portable-manifest.json is missing."
    }

    # Read manifest
    $reader = New-Object System.IO.StreamReader(
        $manifestEntry.Open()
    )

    try {
        $manifestText = $reader.ReadToEnd()
        $manifest = $manifestText | ConvertFrom-Json
    }
    finally {
        $reader.Dispose()
    }

    # Validate manifest identity
    if ($manifest.appName -ne 'KYRO GRAPIX POS') {
        throw "Invalid application name."
    }

    if ($manifest.packageType -ne 'PORTABLE_UPDATE') {
        throw "Invalid package type."
    }

    if ($manifest.updateFormatVersion -ne 1) {
        throw "Unsupported portable update format version."
    }

    if ($manifest.databaseIncluded -ne $false) {
        throw "Database must not be included in a portable update."
    }

    if (
        [string]::IsNullOrWhiteSpace($manifest.appVersion) -or
        $manifest.appVersion -notmatch '^\d+\.\d+\.\d+([\-+][0-9A-Za-z.-]+)?$'
    ) {
        throw "Invalid or missing application version."
    }

    # Required production files
    $requiredFiles = @(
        'dist/index.html',
        'dist/favicon.svg',
        'dist/icons.svg',
        'dist/kyro-grapix-logo.png'
    )

    foreach ($requiredFile in $requiredFiles) {
        if ($requiredFile -notin $entryNames) {
            throw "Required production file is missing: $requiredFile"
        }
    }

    # At least one production asset must exist
    $assetEntries = @(
        $entryNames | Where-Object {
            $_ -match '^dist/assets/.+'
        }
    )

    if ($assetEntries.Count -eq 0) {
        throw "Production dist/assets folder is missing or empty."
    }

    # Reject database-related files
    $databaseEntries = @(
        $entryNames | Where-Object {
            $_ -match '(?i)\.(db|sqlite|sqlite3)$' -or
            $_ -match '(?i)(^|/)(database|databases|indexeddb)(/|$)'
        }
    )

    if ($databaseEntries.Count -gt 0) {
        Write-Host ""
        Write-Host "DATABASE-RELATED ENTRIES DETECTED:" -ForegroundColor Red

        foreach ($entry in $databaseEntries) {
            Write-Host $entry -ForegroundColor Red
        }

        throw "Database-related files were detected."
    }

    # SUCCESS
    Write-Host ""
    Write-Host "PORTABLE UPDATE VALIDATION: PASSED" -ForegroundColor Green
    Write-Host "APP NAME: $($manifest.appName)"
    Write-Host "APP VERSION: $($manifest.appVersion)"
    Write-Host "PACKAGE TYPE: $($manifest.packageType)"
    Write-Host "FORMAT VERSION: $($manifest.updateFormatVersion)"
    Write-Host "DATABASE: NOT INCLUDED"
    Write-Host "PRODUCTION ASSETS: $($assetEntries.Count)"
    Write-Host "ZIP ENTRIES: $($zip.Entries.Count)"
    Write-Host "COMPRESSED SIZE: $($zipInfo.Length) bytes"
    Write-Host "UNCOMPRESSED SIZE: $totalUncompressedSize bytes"
    Write-Host ""
    Write-Host "PORTABLE UPDATE PACKAGE IS VALID." -ForegroundColor Green

    exit 0
}
catch {
    Write-Host ""
    Write-Host "PORTABLE UPDATE VALIDATION FAILED!" -ForegroundColor Red
    Write-Host $_.Exception.Message -ForegroundColor Red

    exit 1
}
finally {
    if ($zip) {
        $zip.Dispose()
    }
}

