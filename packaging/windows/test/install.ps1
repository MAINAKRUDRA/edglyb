# Offline install, replacement and corrupted asset checks against the actual release PE.
param([Parameter(Mandatory)][string]$Exe)
$ErrorActionPreference = 'Stop'
$installer = Join-Path $PSScriptRoot '..\..\..\install.ps1'
$root = Join-Path $env:TEMP ([guid]::NewGuid().ToString('N'))
$dest = Join-Path $root 'Windows & npm'
$bin = Join-Path $dest 'blood-browser.exe'
$asset = 'blood-browser-windows-x64.exe'
$expected = (Get-FileHash -LiteralPath $Exe).Hash
$savedPath = (Get-Item 'HKCU:\Environment').GetValue('Path', '', 'DoNotExpandEnvironmentNames')
[IO.Directory]::CreateDirectory($root) | Out-Null
try {
    Copy-Item -LiteralPath $Exe -Destination (Join-Path $root $asset)
    Set-Content -LiteralPath (Join-Path $root 'NOTICES.txt') -Value 'Test notices'
    $sums = foreach ($file in @($asset, 'NOTICES.txt')) {
        $hash = (Get-FileHash -LiteralPath (Join-Path $root $file)).Hash.ToLowerInvariant()
        "$hash  $file"
    }
    $sums | Set-Content -LiteralPath (Join-Path $root 'SHA256SUMS')
    & $installer -InstallDir $dest -FromDirectory $root
    & $installer -InstallDir $dest -FromDirectory $root
    if ((Get-FileHash -LiteralPath $bin).Hash -ne $expected) { throw 'Wrong installed binary' }
    # -AddToPath must leave other entries exactly as stored, variables included (#225).
    [Environment]::SetEnvironmentVariable('Path', '%USERPROFILE%\bin;C:\Other', 'User')
    & $installer -InstallDir $dest -FromDirectory $root -AddToPath
    & $installer -InstallDir $dest -FromDirectory $root -AddToPath
    $storedPath = (Get-Item 'HKCU:\Environment').GetValue('Path', '', 'DoNotExpandEnvironmentNames')
    $entries = @($storedPath -split ';')
    if ($entries -notcontains '%USERPROFILE%\bin') { throw 'Installer expanded a variable in another PATH entry' }
    if ($entries -notcontains 'C:\Other') { throw 'Installer dropped another PATH entry' }
    if (@($entries | Where-Object { $_ -eq $dest }).Count -ne 1) { throw 'Installer did not add its folder to PATH exactly once' }
    Set-Content -LiteralPath (Join-Path $root $asset) -Value 'corrupt'
    try {
        & $installer -InstallDir $dest -FromDirectory $root
        throw 'Installed an unverified executable'
    } catch {
        if ($_.Exception.Message -notlike 'SHA-256 mismatch*') { throw }
    }
    if ((Get-FileHash -LiteralPath $bin).Hash -ne $expected) { throw 'Update damaged the old installation' }
} finally {
    [Environment]::SetEnvironmentVariable('Path', $savedPath, 'User')
    Remove-Item -LiteralPath $root -Recurse -Force
}
