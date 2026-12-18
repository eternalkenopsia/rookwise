# Requires PowerShell 7
$ErrorActionPreference = 'Stop'
$source = Join-Path $PSScriptRoot 'extension'
$output = Join-Path $PSScriptRoot 'dist'
$manifest = Get-Content -Raw (Join-Path $source 'manifest.json') | ConvertFrom-Json
New-Item -ItemType Directory -Force $output | Out-Null
foreach ($browser in 'firefox','chromium') {
    $stage = Join-Path $output $browser
    if (Test-Path $stage) { $stage = Join-Path $output ([guid]::NewGuid().ToString()) }
    New-Item -ItemType Directory $stage | Out-Null
    Copy-Item "$source/*" -Destination $stage
    $file = Join-Path $stage 'manifest.json'
    if ($browser -eq 'chromium') {
        $manifest.PSObject.Properties.Remove('browser_specific_settings')
        $manifest | Add-Member -NotePropertyName minimum_chrome_version -NotePropertyValue '111'
        $manifest | ConvertTo-Json -Depth 20 | Set-Content $file -Encoding utf8NoBOM
    }
    $zip = Join-Path $output "rookwise-$browser-$($manifest.version).zip"
    Compress-Archive -Path "$stage/*" -DestinationPath $zip -Force
    Get-FileHash $zip | Select-Object Hash, Path
}
