
param(
    [Parameter(Mandatory = $true)]
    [string]$ProjectRoot
)

$ErrorActionPreference = 'Stop'

Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

$stage = $null
$archive = $null

try {
    # Resolve project paths
    $ProjectRoot = (Resolve-Path -LiteralPath $ProjectRoot).Path

    $packagePath = Join-Path $ProjectRoot 'package.json'
    $distPath = Join-Path $ProjectRoot 'dist'
    $outputFolder = Join-Path $ProjectRoot 'application-updates'

    if (!(Test-Path -LiteralPath $packagePath -PathType Leaf)) {
        throw 'package.json was not found.'
    }

    if (!(Test-Path -LiteralPath $distPath -PathType Container)) {
        throw 'Production dist folder was not found. Build the application first.'
    }

    # Read application version
    $package = Get-Content -LiteralPath $packagePath -Raw |
        ConvertFrom-Json

    $version = [string]$package.version

    if ($version -notmatch '^\d+\.\d+\.\d+([\-+][0-9A-Za-z.-]+)?$') {
        throw "Invalid application version: $version"
    }

    # Required production files
    $requiredFiles = @(
        'index.html',
        'favicon.svg',
        'icons.svg',
        'kyro-grapix-logo.png'
    )

    foreach ($file in $requiredFiles) {
        $filePath = Join-Path $distPath $file

        if (!(Test-Path -LiteralPath $filePath -PathType Leaf)) {
            throw "Required production file is missing: dist/$file"
        }
    }

    # Verify assets folder
    $assetsPath = Join-Path $distPath 'assets'

    if (
        !(Test-Path -LiteralPath $assetsPath -PathType Container) -or
        !(Get-ChildItem -LiteralPath $assetsPath -File -Recurse |
            Select-Object -First 1)
    ) {
        throw 'Production dist/assets is missing or empty.'
    }

    # Reject symbolic links and reparse points
    $allItems = Get-ChildItem -LiteralPath $distPath -Force -Recurse

    $linkedItems = @(
        $allItems | Where-Object {
            ($_.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0
        }
    )

    if ($linkedItems.Count -gt 0) {
        throw "Symbolic link or reparse point detected: $($linkedItems[0].FullName)"
    }

    # Reject database-related files
    $forbiddenFiles = @(
        Get-ChildItem -LiteralPath $distPath -File -Recurse |
        Where-Object {
            $_.Extension -match '^\.(db|sqlite|sqlite3)$' -or
            $_.FullName -match '(?i)[\\/](database|databases|indexeddb)[\\/]'
        }
    )

    if ($forbiddenFiles.Count -gt 0) {
        throw "Database-related file detected: $($forbiddenFiles[0].FullName)"
    }

    # Create output folder
    New-Item -ItemType Directory -Path $outputFolder -Force |
        Out-Null

    # Create temporary staging directory
    $stage = Join-Path $outputFolder (
        '.staging_' + [guid]::NewGuid().ToString('N')
    )

    New-Item -ItemType Directory -Path $stage -Force |
        Out-Null

    # Copy ONLY production dist
    Copy-Item `
        -LiteralPath $distPath `
        -Destination $stage `
        -Recurse `
        -Force

    # Create portable manifest
    $manifest = [ordered]@{
        appName = 'KYRO GRAPIX POS'
        appVersion = $version
        packageType = 'PORTABLE_UPDATE'
        updateFormatVersion = 1
        databaseIncluded = $false
        createdAt = (Get-Date).ToString('o')
    }

    $manifestPath = Join-Path $stage 'portable-manifest.json'

    $manifestJson = $manifest |
        ConvertTo-Json -Depth 5

    # Save UTF-8 without BOM
    $utf8NoBom = New-Object System.Text.UTF8Encoding($false)

    [System.IO.File]::WriteAllText(
        $manifestPath,
        $manifestJson,
        $utf8NoBom
    )

    # Official filename
    $zipName = "KYRO_GRAPIX_POS_UPDATE_V$version.zip"
    $zipPath = Join-Path $outputFolder $zipName

    if (Test-Path -LiteralPath $zipPath) {
        Remove-Item -LiteralPath $zipPath -Force
    }

    # Create ZIP with manifest and dist at ZIP root
    [System.IO.Compression.ZipFile]::CreateFromDirectory(
        $stage,
        $zipPath,
        [System.IO.Compression.CompressionLevel]::Optimal,
        $false
    )

    # Validate generated ZIP structure
    $archive = [System.IO.Compression.ZipFile]::OpenRead($zipPath)

    $entryNames = @(
        $archive.Entries |
        ForEach-Object {
            $_.FullName.Replace('\', '/')
        }
    )

    $requiredEntries = @(
        'portable-manifest.json',
        'dist/index.html',
        'dist/favicon.svg',
        'dist/icons.svg',
        'dist/kyro-grapix-logo.png'
    )

    foreach ($entry in $requiredEntries) {
        if ($entry -notin $entryNames) {
            throw "Generated ZIP is missing: $entry"
        }
    }

    if (!($entryNames | Where-Object {
        $_ -match '^dist/assets/.+'
    })) {
        throw 'ZIP does not contain production asset files.'
    }

    # Check entry count
    if ($archive.Entries.Count -gt 5000) {
        throw 'ZIP exceeds the 5000-entry limit.'
    }

    # Check total uncompressed size
    [long]$totalUncompressedSize = 0

    foreach ($entry in $archive.Entries) {
        $totalUncompressedSize += $entry.Length
    }

    if ($totalUncompressedSize -gt 500MB) {
        throw 'Uncompressed ZIP content exceeds 500 MB.'
    }

    # Check compressed ZIP size
    $archive.Dispose()
    $archive = $null

    $zipInfo = Get-Item -LiteralPath $zipPath

    if ($zipInfo.Length -gt 500MB) {
        throw 'Generated ZIP exceeds 500 MB.'
    }

    # Success
    Write-Output 'PORTABLE UPDATE EXPORT: SUCCESS'
    Write-Output "APP VERSION: $version"
    Write-Output "ZIP_PATH: $zipPath"
    Write-Output "ZIP_SIZE: $($zipInfo.Length)"
    Write-Output "UNCOMPRESSED_SIZE: $totalUncompressedSize"
    Write-Output 'DATABASE INCLUDED: NO'
}
catch {
    Write-Error $_.Exception.Message
    exit 1
}
finally {
    if ($archive) {
        $archive.Dispose()
    }

    if ($stage -and (Test-Path -LiteralPath $stage)) {
        Remove-Item `
            -LiteralPath $stage `
            -Recurse `
            -Force `
            -ErrorAction SilentlyContinue
    }
}
