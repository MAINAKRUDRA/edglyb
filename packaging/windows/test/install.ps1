# Offline install, replacement and corrupted asset checks against the actual release PE.
param([Parameter(Mandatory)][string]$Exe)
$ErrorActionPreference = 'Stop'
$installer = Join-Path $PSScriptRoot '..\..\..\install.ps1'
$root = Join-Path $env:TEMP ([guid]::NewGuid().ToString('N'))
$dest = Join-Path $root 'Windows & npm'
$bin = Join-Path $dest 'blood-browser.exe'
$asset = 'blood-browser-windows-x64.exe'
$expected = (Get-FileHash -LiteralPath $Exe).Hash
[IO.Directory]::CreateDirectory($root) | Out-Null
try {
    Copy-Item -LiteralPath $Exe -Destination (Join-Path $root $asset)
    Set-Content -LiteralPath (Join-Path $root 'NOTICES.txt') -Value 'Test notices'
    $sums = foreach ($file in @($asset, 'NOTICES.txt')) {
        $hash = (Get-FileHash -LiteralPath (Join-Path $root $file)).Hash.ToLowerInvariant()
        "$hash  $file"
    }
    $sums | Set-Content -LiteralPath (Join-Path $root 'SHA256SUMS')
    # -Version downloads that release, and only installs the version it asked for.
    $downloads = [Collections.Generic.List[string]]::new()
    function Invoke-WebRequest([switch]$UseBasicParsing, $Uri, $OutFile) {
        $downloads.Add($Uri)
        Copy-Item -LiteralPath (Join-Path $root (Split-Path -Leaf $Uri)) -Destination $OutFile
    }
    $releases = 'https://github.com/context-dot-dev/blood-browser/releases'
    $tag = "$(& $Exe version)" -replace '^blood-browser ', 'v'
    foreach ($case in @(@{ Options = @{}; From = "$releases/latest/download" }, @{ Options = @{ Version = $tag }; From = "$releases/download/$tag" })) {
        $downloads.Clear()
        $options = $case.Options
        & $installer -InstallDir $dest @options
        $wanted = @('SHA256SUMS', $asset, 'NOTICES.txt' | ForEach-Object { "$($case.From)/$_" })
        if ("$downloads" -ne "$wanted") { throw "Downloaded $downloads, not $wanted" }
    }
    # A syntactically valid but unavailable release is fetched, then rejected without replacing the old installation.
    $downloads.Clear()
    $failure = ''
    try { & $installer -InstallDir $dest -Version 'v0.0.0' } catch { $failure = $_.Exception.Message }
    if ($failure -notlike '*not v0.0.0*') { throw "-Version v0.0.0 gave '$failure'" }
    if ($downloads.Count -ne 3) { throw "-Version v0.0.0 downloaded $downloads" }
    if ((Get-FileHash -LiteralPath $bin).Hash -ne $expected) { throw 'A refused version damaged the old installation' }
    # Malformed tags fail before any download. Construct the Arabic digits to keep this script Windows PowerShell 5.1-safe when BOM-less.
    $nonAsciiTag = 'v' + [string][char]0x0661 + '.' + [string][char]0x0660 + '.' + [string][char]0x0660
    foreach ($case in @(
        @{ Version = ''; Error = '*release tag*' }
        @{ Version = 'V1.0.0'; Error = '*release tag*' }
        @{ Version = "v1.0.0`n"; Error = '*release tag*' }
        @{ Version = $nonAsciiTag; Error = '*release tag*' }
        @{ Version = '../v1.0.0'; Error = '*release tag*' }
    )) {
        $downloads.Clear()
        $failure = ''
        try { & $installer -InstallDir $dest -Version $case.Version } catch { $failure = $_.Exception.Message }
        if ($failure -notlike $case.Error) { throw "-Version $($case.Version) gave '$failure'" }
        if ($downloads.Count -ne 0) { throw "Refused -Version $($case.Version) downloaded $downloads" }
        if ((Get-FileHash -LiteralPath $bin).Hash -ne $expected) { throw 'A refused version damaged the old installation' }
    }
    Remove-Item -LiteralPath Function:\Invoke-WebRequest
    & $installer -InstallDir $dest -FromDirectory $root
    & $installer -InstallDir $dest -FromDirectory $root
    if ((Get-FileHash -LiteralPath $bin).Hash -ne $expected) { throw 'Wrong installed binary' }
    Set-Content -LiteralPath (Join-Path $root $asset) -Value 'corrupt'
    try {
        & $installer -InstallDir $dest -FromDirectory $root
        throw 'Installed an unverified executable'
    } catch {
        if ($_.Exception.Message -notlike 'SHA-256 mismatch*') { throw }
    }
    if ((Get-FileHash -LiteralPath $bin).Hash -ne $expected) { throw 'Update damaged the old installation' }
} finally {
    Remove-Item -LiteralPath $root -Recurse -Force
}
