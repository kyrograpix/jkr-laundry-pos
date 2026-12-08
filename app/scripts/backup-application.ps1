
$ErrorActionPreference = 'Stop'

$projectRoot = Split-Path -Parent $PSScriptRoot
$packagePath = Join-Path $projectRoot 'package.json'

$package = Get-Content $packagePath -Raw | ConvertFrom-Json
$version = $package.version
$dateStamp = Get-Date -Format 'yyyy-MM-dd_HHmmss'
$backupDate = (Get-Date).ToString('o')

$backupFolder = Join-Path $projectRoot 'application-backups'
New-Item -ItemType Directory -Path $backupFolder -Force | Out-Null

$zipName = "KYRO_GRAPIX_POS_V$($version)_APP_BACKUP_$($dateStamp).zip"
$zipPath = Join-Path $backupFolder $zipName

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

$stagingFolder = Join-Path $backupFolder "_staging_$dateStamp"

try {
    New-Item -ItemType Directory -Path $stagingFolder -Force | Out-Null

    foreach ($item in $items) {
        $source = Join-Path $projectRoot $item

        if (-not (Test-Path $source)) {
            throw "Required project item is missing: $item"
        }

        Copy-Item -Path $source -Destination $stagingFolder -Recurse -Force
    }

    $manifest = [ordered]@{
        appName = 'KYRO GRAPIX POS'
        appVersion = $version
        backupFormatVersion = 1
        backupDate = $backupDate
        backupType = 'APPLICATION'
        databaseIncluded = $false
        requiredItems = $items
    }

    $manifestPath = Join-Path $stagingFolder 'backup-manifest.json'

    $manifest | ConvertTo-Json -Depth 5 |
        Set-Content -Path $manifestPath -Encoding UTF8

    Compress-Archive `
    -Path (Join-Path $stagingFolder '*') `
    -DestinationPath $zipPath `
    -CompressionLevel Optimal `
    -Force

if (-not (Test-Path $zipPath)) {
    throw 'ZIP backup file was not created.'
}

Write-Host ""
Write-Host "VERIFYING ZIP INTEGRITY..." -ForegroundColor Yellow

$archive = $null

try {
    $archive = [System.IO.Compression.ZipFile]::OpenRead($zipPath)

    $archiveEntries = @($archive.Entries | ForEach-Object {
        $_.FullName.Replace('\', '/')
    })

    if (-not ($archiveEntries -contains 'backup-manifest.json')) {
        throw "Backup manifest is missing from ZIP."
    }

    foreach ($item in $items) {
        if ($item -in @('src', 'public', 'scripts')) {
            $found = $archiveEntries |
                Where-Object { $_.StartsWith("$item/") } |
                Select-Object -First 1
        }
        else {
            $found = $archiveEntries |
                Where-Object { $_ -eq $item } |
                Select-Object -First 1
        }

        if (-not $found) {
            throw "Required item missing from ZIP: $item"
        }
    }

    $databaseFiles = $archiveEntries |
        Where-Object { $_ -match '(?i)\.(db|sqlite|sqlite3)$' }

    if ($databaseFiles) {
        throw "Database files detected in application backup."
    }

    Write-Host "ZIP INTEGRITY: PASSED" -ForegroundColor Green
    Write-Host "MANIFEST: VERIFIED" -ForegroundColor Green
    Write-Host "REQUIRED FILES: VERIFIED" -ForegroundColor Green
    Write-Host "DATABASE FILES: NONE DETECTED" -ForegroundColor Green
}
finally {
    if ($archive) {
        $archive.Dispose()
    }
}

    $backupFile = Get-Item $zipPath

    Write-Host ''
    Write-Host 'APPLICATION BACKUP CREATED SUCCESSFULLY!' -ForegroundColor Green
    Write-Host "FILE: $($backupFile.FullName)"
    Write-Host "SIZE: $([math]::Round($backupFile.Length / 1MB, 2)) MB"
    Write-Host 'MANIFEST: INCLUDED'
    Write-Host 'DATABASE: NOT INCLUDED'
}
catch {
    Write-Host ''
    Write-Host 'APPLICATION BACKUP FAILED!' -ForegroundColor Red
    Write-Host $_.Exception.Message -ForegroundColor Red
    exit 1
}
finally {
    if (Test-Path $stagingFolder) {
        Remove-Item $stagingFolder -Recurse -Force
    }
}
