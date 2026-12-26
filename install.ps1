# Install or update the native Windows x64 CLI for the current user.
[CmdletBinding()]
param(
    [string]$InstallDir = (Join-Path $env:LOCALAPPDATA 'Programs\Blood Browser'),
    [string]$Version,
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
if ($PSBoundParameters.ContainsKey('Version') -and $Version -cnotmatch '\Av[0-9]+\.[0-9]+\.[0-9]+\z') { throw '-Version needs a release tag, such as v1.2.3.' }
$release = if ($PSBoundParameters.ContainsKey('Version')) { "download/$Version" } else { 'latest/download' }
$base = "https://github.com/context-dot-dev/blood-browser/releases/$release"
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
    $installed = & $exe version
    if ($LASTEXITCODE -ne 0 -or $installed -notmatch '^blood-browser \d+\.\d+\.\d+$') {
        throw 'The new browser could not start. Check that the processor supports x86-64-v3.'
    }
    if ($PSBoundParameters.ContainsKey('Version') -and $installed -ne "blood-browser $($Version.Substring(1))") { throw "This is $installed, not $Version." }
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
    $userPath = [Environment]::GetEnvironmentVariable('Path', 'User')
    if (($userPath -split ';') -notcontains $InstallDir) {
        $entries = @($userPath, $InstallDir) | Where-Object { $_ }
        [Environment]::SetEnvironmentVariable('Path', ($entries -join ';'), 'User')
    }
    if (($env:Path -split ';') -notcontains $InstallDir) { $env:Path += ";$InstallDir" }
}
Write-Output "Installed $installed at $target"
