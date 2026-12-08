$ErrorActionPreference = 'Stop'

Add-Type -AssemblyName System.IO.Compression.FileSystem
Add-Type -AssemblyName System.Windows.Forms

$zip = $null

try {
    Write-Host ""
    Write-Host "KYRO GRAPIX POS - APPLICATION BACKUP VALIDATOR" -ForegroundColor Cyan
    Write-Host "==============================================" -ForegroundColor Cyan

    $dialog = New-Object System.Windows.Forms.OpenFileDialog
    $dialog.Title = "Select KYRO GRAPIX Application Backup"
    $dialog.Filter = "Application Backup (*.zip)|*.zip"
    $dialog.Multiselect = $false

    if ($dialog.ShowDialog() -ne [System.Windows.Forms.DialogResult]::OK) {
        Write-Host "Validation cancelled." -ForegroundColor Yellow
        exit 0
    }

    $zipPath = $dialog.FileName

    Write-Host ""
    Write-Host "SELECTED FILE: $zipPath" -ForegroundColor Gray
    Write-Host "VALIDATING BACKUP..." -ForegroundColor Yellow

    $zip = [System.IO.Compression.ZipFile]::OpenRead($zipPath)

    $manifestEntry = $zip.Entries |
        Where-Object { $_.FullName -eq 'backup-manifest.json' } |
        Select-Object -First 1

    if (-not $manifestEntry) {
        throw "backup-manifest.json is missing."
    }

    $reader = New-Object System.IO.StreamReader($manifestEntry.Open())

    try {
        $manifestText = $reader.ReadToEnd()
        $manifest = $manifestText | ConvertFrom-Json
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
        throw "Unsupported backup format version."
    }

    if ($manifest.databaseIncluded -ne $false) {
        throw "Database must not be included in an application backup."
    }

    if ([string]::IsNullOrWhiteSpace($manifest.appVersion)) {
        throw "Application version is missing."
    }

    $packageEntry = $zip.Entries |
        Where-Object { $_.FullName -eq 'package.json' } |
        Select-Object -First 1

    if (-not $packageEntry) {
        throw "package.json is missing."
    }

    $packageReader = New-Object System.IO.StreamReader($packageEntry.Open())

    try {
        $packageText = $packageReader.ReadToEnd()
        $package = $packageText | ConvertFrom-Json
    }
    finally {
        $packageReader.Dispose()
    }

    if ($package.version -ne $manifest.appVersion) {
        throw "Application version does not match the manifest."
    }

    $entryNames = @($zip.Entries | ForEach-Object {
        $_.FullName.Replace('\', '/')
    })

    foreach ($item in $manifest.requiredItems) {
        $normalizedItem = $item.Replace('\', '/')

        if ($normalizedItem -in @('src', 'public', 'scripts')) {
            $found = $entryNames |
                Where-Object { $_.StartsWith("$normalizedItem/") } |
                Select-Object -First 1
        }
        else {
            $found = $entryNames |
                Where-Object { $_ -eq $normalizedItem } |
                Select-Object -First 1
        }

        if (-not $found) {
            throw "Required backup item is missing: $item"
        }
    }

    $databaseEntries = $entryNames |
    Where-Object {
        $_ -match '(?i)\.(db|sqlite|sqlite3)$' -or
        $_ -match '(?i)(^|/)(database|databases|indexeddb)/.*\.(db|sqlite|sqlite3)$'
    }

    if ($databaseEntries) {
    Write-Host ""
    Write-Host "DETECTED DATABASE-RELATED ENTRIES:" -ForegroundColor Yellow

    foreach ($entry in $databaseEntries) {
        Write-Host $entry -ForegroundColor Red
    }

    throw "Database-related files were detected in the application backup."
}

    Write-Host ""
    Write-Host "APPLICATION BACKUP VALIDATION PASSED!" -ForegroundColor Green
    Write-Host "APP NAME: $($manifest.appName)"
    Write-Host "APP VERSION: $($manifest.appVersion)"
    Write-Host "BACKUP DATE: $($manifest.backupDate)"
    Write-Host "FORMAT VERSION: $($manifest.backupFormatVersion)"
    Write-Host "DATABASE: NOT INCLUDED"
    Write-Host "REQUIRED FILES: COMPLETE"
    Write-Host ""
    Write-Host "THIS BACKUP IS VALIDATED AND READY FOR THE NEXT RESTORE STEP." -ForegroundColor Green
}
catch {
    Write-Host ""
    Write-Host "APPLICATION BACKUP VALIDATION FAILED!" -ForegroundColor Red
    Write-Host $_.Exception.Message -ForegroundColor Red
}
finally {
    if ($zip) {
        $zip.Dispose()
    }

    if ($dialog) {
        $dialog.Dispose()
    }
}