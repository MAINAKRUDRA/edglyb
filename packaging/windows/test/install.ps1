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
    & $installer -InstallDir $dest -FromDirectory $root
    & $installer -InstallDir $dest -FromDirectory $root
    if ((Get-FileHash -LiteralPath $bin).Hash -ne $expected) { throw 'Wrong installed binary' }
    # An empty HKEY_CURRENT_USER for this process, so that the real PATH is never touched.
    Add-Type -Namespace BloodUninstallTest -Name Registry -MemberDefinition '[DllImport("advapi32.dll")] public static extern int RegOverridePredefKey(IntPtr key, IntPtr replacement);'
    $hkcu = [IntPtr]::new([int]-2147483647)
    $hiveName = "Software\blood-browser-test-$([guid]::NewGuid().ToString('N'))"
    $hive = [Microsoft.Win32.Registry]::CurrentUser.CreateSubKey($hiveName)
    $sessionPath = $env:Path
    try {
        $environment = $hive.CreateSubKey('Environment')
        function Set-TestPath($value) { $environment.SetValue('Path', $value, 'ExpandString') }
        function Assert-TestPath($expected) {
            $found = $environment.GetValue('Path', '', 'DoNotExpandEnvironmentNames')
            if ($found -ne $expected) { throw "PATH is '$found', not '$expected'" }
            if ($environment.GetValueKind('Path') -ne 'ExpandString') { throw 'PATH no longer expands variables' }
        }
        Set-TestPath 'only in the test'
        if ([BloodUninstallTest.Registry]::RegOverridePredefKey($hkcu, $hive.Handle.DangerousGetHandle()) -ne 0 -or
            [Environment]::GetEnvironmentVariable('Path', 'User') -ne 'only in the test') { throw 'Could not replace HKEY_CURRENT_USER' }

        # Uninstalling removes the browser, its folder and its PATH entry, and nothing else.
        $gone = [IO.Path]::GetFullPath((Join-Path $root 'Uninstall & test'))
        & $installer -InstallDir $gone -FromDirectory $root
        Set-TestPath "%USERPROFILE%\bin;$gone;C:\Other;"
        $env:Path = "$sessionPath;$gone"
        & $installer -InstallDir $gone -Uninstall
        if (Test-Path -LiteralPath $gone) { throw 'Uninstall left its folder' }
        Assert-TestPath '%USERPROFILE%\bin;C:\Other;'
        if ($env:Path -ne $sessionPath) { throw 'Uninstall left its entry in this session' }
        & $installer -InstallDir $gone -Uninstall
        Assert-TestPath '%USERPROFILE%\bin;C:\Other;'

        # A folder with other files stays, and so does its PATH entry.
        & $installer -InstallDir $gone -FromDirectory $root
        Set-Content -LiteralPath (Join-Path $gone 'other.txt') -Value 'Mine'
        Set-TestPath "C:\Other;$gone"
        & $installer -InstallDir $gone -Uninstall
        if (@(Get-ChildItem -LiteralPath $gone).Name -join ',' -ne 'other.txt') { throw 'Uninstall removed the wrong files' }
        Assert-TestPath "C:\Other;$gone"

        # Without the browser beside it, NOTICES.txt belongs to something else.
        Set-Content -LiteralPath (Join-Path $gone 'NOTICES.txt') -Value 'Mine'
        & $installer -InstallDir $gone -Uninstall
        if (-not (Test-Path -LiteralPath (Join-Path $gone 'NOTICES.txt'))) { throw 'Uninstall removed an unrelated file' }
        # A missing install must not claim or remove a pre-existing PATH entry.
        Remove-Item -Recurse -Force -LiteralPath $gone
        Set-TestPath "C:\Other;$gone"
        & $installer -InstallDir $gone -Uninstall
        Assert-TestPath "C:\Other;$gone"
    } finally {
        [BloodUninstallTest.Registry]::RegOverridePredefKey($hkcu, [IntPtr]::Zero) | Out-Null
        [Microsoft.Win32.Registry]::CurrentUser.DeleteSubKeyTree($hiveName)
        $env:Path = $sessionPath
    }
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
