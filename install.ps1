# Install or update the native Windows x64 CLI for the current user.
[CmdletBinding()]
param(
    [string]$InstallDir = (Join-Path $env:LOCALAPPDATA 'Programs\Blood Browser'),
    [string]$FromDirectory,
    [switch]$AddToPath
)
$ErrorActionPreference = 'Stop'
if ($env:OS -ne 'Windows_NT' -or $env:PROCESSOR_ARCHITECTURE -ne 'AMD64') {
    throw 'Use x64 PowerShell on Windows with an x86-64-v3 CPU (AVX2).'
}
$InstallDir = [IO.Path]::GetFullPath($InstallDir)
if ($AddToPath -and $InstallDir.Contains(';')) { throw 'PATH entries cannot contain semicolons.' }
$asset = 'blood-browser-windows-x64.exe'
$target = Join-Path $InstallDir 'blood-browser.exe'
$base = 'https://github.com/context-dot-dev/blood-browser/releases/latest/download'
$stage = Join-Path $InstallDir ([guid]::NewGuid().ToString('N'))
[IO.Directory]::CreateDirectory($stage) | Out-Null
try {
    foreach ($file in @('SHA256SUMS', $asset, 'NOTICES.txt')) {
        $path = Join-Path $stage $file
        if ($FromDirectory) {
            Copy-Item -LiteralPath (Join-Path $FromDirectory $file) -Destination $path
        } else {
            Invoke-WebRequest -UseBasicParsing -Uri "$base/$file" -OutFile $path
        }
    }
    $sums = Get-Content -LiteralPath (Join-Path $stage 'SHA256SUMS')
    foreach ($file in @($asset, 'NOTICES.txt')) {
        $hash = (Get-FileHash -LiteralPath (Join-Path $stage $file) -Algorithm SHA256).Hash.ToLowerInvariant()
        if ($sums -notcontains "$hash  $file") { throw "SHA-256 mismatch for $file" }
    }
    $exe = Join-Path $stage $asset
    $version = & $exe version
    if ($LASTEXITCODE -ne 0 -or $version -notmatch '^blood-browser \d+\.\d+\.\d+$') {
        throw 'The new browser could not start. Check that the processor supports x86-64-v3.'
    }
    [IO.File]::Copy((Join-Path $stage 'NOTICES.txt'), (Join-Path $InstallDir 'NOTICES.txt'), $true)
    if ([IO.File]::Exists($target)) {
        [IO.File]::Replace($exe, $target, (Join-Path $stage 'previous.exe'))
    } else {
        [IO.File]::Move($exe, $target)
    }
} finally {
    Remove-Item -Recurse -Force -LiteralPath $stage
}
if ($AddToPath) {
    $key = [Microsoft.Win32.Registry]::CurrentUser.CreateSubKey('Environment')
    try {
        # [Environment] would expand entries like %USERPROFILE%\bin and save them that way.
        $userPath = $key.GetValue('Path', $null, 'DoNotExpandEnvironmentNames')
        $isInstallDir = { $_.TrimEnd('\') -eq $InstallDir.TrimEnd('\') }
        $expanded = [Environment]::ExpandEnvironmentVariables([string]$userPath)
        if (-not ($expanded -split ';' | Where-Object $isInstallDir)) {
            $kind = if ($null -ne $userPath) { $key.GetValueKind('Path') } else { 'ExpandString' }
            $entries = @($userPath, $InstallDir) | Where-Object { $_ }
            $key.SetValue('Path', ($entries -join ';'), $kind)
            # Clearing a variable that doesn't exist only tells running programs that PATH changed.
            [Environment]::SetEnvironmentVariable("BLOOD_BROWSER_$([guid]::NewGuid().ToString('N'))", $null, 'User')
        }
    } finally {
        $key.Dispose()
    }
    if (-not ($env:Path -split ';' | Where-Object $isInstallDir)) { $env:Path += ";$InstallDir" }
}
Write-Output "Installed $version at $target"
