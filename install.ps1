<#
.SYNOPSIS
Blood Browser on Windows in one step.

.DESCRIPTION
  .\install.ps1 [install|build|doctor|update|uninstall] [-Prefix DIR] [-Version TAG] [-From DIR]

  install     download the finished Windows x64 program, verify its SHA-256 and install it
  build       compile it from this checkout: Windows x64, needs Blood 0.0.21, Clang 16+ and lld-link
  doctor      say what building would still need
  update      install the newest version again
  uninstall   remove the program
#>
[CmdletBinding()]
param(
    [Parameter(Position = 0)]
    [ValidateSet('install', 'build', 'doctor', 'update', 'uninstall')]
    [string]$Action = 'install',
    [string]$Prefix = '',
    [string]$Version = 'latest',
    [string]$From = ''
)

$ErrorActionPreference = 'Stop'
$Repo = 'context-dot-dev/blood-browser'
$Name = 'blood-browser.exe'
$Asset = 'blood-browser-windows-x64.gz'
$BloodVersion = '0.0.21'

if ([Environment]::Is64BitOperatingSystem -eq $false -or $env:PROCESSOR_ARCHITECTURE -notmatch 'AMD64') {
    Write-Error 'Blood Browser needs 64-bit Windows on x64.'
    exit 1
}
if ([string]::IsNullOrWhiteSpace($Prefix)) {
    $base = $env:LOCALAPPDATA
    if ([string]::IsNullOrWhiteSpace($base)) { $base = Join-Path $env:USERPROFILE 'AppData\Local' }
    $Prefix = Join-Path $base 'Programs\blood-browser'
}
$dest = Join-Path $Prefix 'bin\blood-browser.exe'
$work = Join-Path $env:TEMP ('blood-browser-' + [Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Force -Path $work | Out-Null

function Write-Step([string]$Message) { Write-Host $Message }

function Add-ToUserPath([string]$Dir) {
    $current = [Environment]::GetEnvironmentVariable('Path', 'User')
    if ([string]::IsNullOrWhiteSpace($current)) { $current = '' }
    $parts = @($current -split ';' | Where-Object { $_ -ne '' })
    if ($parts -notcontains $Dir) {
        $new = ($parts + $Dir) -join ';'
        [Environment]::SetEnvironmentVariable('Path', $new, 'User')
        Write-Step "Added $Dir to your user PATH. Open a new terminal to use blood-browser."
    }
}

function Get-RemoteFile([string]$Url, [string]$OutFile) {
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    Invoke-WebRequest -UseBasicParsing -Uri $Url -OutFile $OutFile
}

function Install-Program([string]$Path) {
    New-Item -ItemType Directory -Force -Path (Split-Path $dest) | Out-Null
    Copy-Item -Force $Path $dest
    & $dest version | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'The program does not start on this machine.' }
    Add-ToUserPath (Split-Path $dest)
    Write-Step ("Installed " + (& $dest version) + ": " + $dest)
}

function Install-Finished {
    $at = if ($Version -eq 'latest') { 'latest/download' } else { "download/$Version" }
    $base = "https://github.com/$Repo/releases/$at"
    $sums = Join-Path $work 'SHA256SUMS'
    $gz = Join-Path $work $Asset
    $exe = Join-Path $work $Name
    if ($From) {
        Copy-Item (Join-Path $From $Asset) $gz
        Copy-Item (Join-Path $From 'SHA256SUMS') $sums
    } else {
        Get-RemoteFile "$base/$Asset" $gz
        Get-RemoteFile "$base/SHA256SUMS" $sums
    }
    $want = $null
    foreach ($line in Get-Content $sums) {
        if ($line -match '^([0-9a-fA-F]{64})\s+\*?(.+)$' -and $Matches[2].Trim() -eq $Asset) { $want = $Matches[1].ToLower() }
    }
    if (-not $want) { throw "SHA256SUMS has no entry for $Asset. Nothing was installed." }
    $have = (Get-FileHash -Algorithm SHA256 $gz).Hash.ToLower()
    if ($have -ne $want) { throw "$Asset does not match its SHA-256. Nothing was installed." }
    $in = [System.IO.File]::OpenRead($gz)
    try {
        $out = [System.IO.File]::Create($exe)
        try {
            $gzip = New-Object System.IO.Compression.GZipStream($in, [System.IO.Compression.CompressionMode]::Decompress)
            try { $gzip.CopyTo($out) } finally { $gzip.Dispose() }
        } finally { $out.Dispose() }
    } finally { $in.Dispose() }
    Install-Program $exe
}

function Test-Command([string]$Name) {
    return [bool](Get-Command $Name -ErrorAction SilentlyContinue)
}

function Invoke-Doctor {
    $missing = 0
    if (-not (Test-Command 'clang')) { Write-Host 'Missing clang. Fix: winget install LLVM.LLVM'; $missing = 1 }
    if (-not (Test-Command 'lld-link')) { Write-Host 'Missing lld-link. Fix: winget install LLVM.LLVM'; $missing = 1 }
    if (-not (Test-Command 'blood')) { Write-Host "Blood $BloodVersion will be needed: https://github.com/anomalyco/blood/releases/tag/v$BloodVersion"; $missing = 1 }
    if (-not (Test-Command 'git')) { Write-Host 'Missing git. Fix: winget install Git.Git'; $missing = 1 }
    $fonts = 0
    if ($env:SystemRoot) {
        $dir = Join-Path $env:SystemRoot 'Fonts'
        if (Test-Path $dir) { $fonts = @(Get-ChildItem $dir -Filter '*.ttf').Count }
    }
    if ($fonts -eq 0) { Write-Host 'No system fonts found.' }
    if ($missing -eq 0) { Write-Host 'Build prerequisites found.' }
    return $missing
}

function Invoke-Build {
    $need = Invoke-Doctor
    if ($need -ne 0) { throw 'Install the missing prerequisites first.' }
    if (-not (Test-Path 'workspace.blood')) { throw 'Building needs a checkout of the repository.' }
    Push-Location (Split-Path $MyInvocation.MyCommand.Path)
    try {
        & blood pkg fetch
        if ($LASTEXITCODE -ne 0) { throw 'blood pkg fetch failed' }
        New-Item -ItemType Directory -Force 'out' | Out-Null
        & blood build app.main --release -o 'out\blood-browser.exe'
        if ($LASTEXITCODE -ne 0) { throw 'blood build failed' }
    } finally { Pop-Location }
    Install-Program (Join-Path (Split-Path $MyInvocation.MyCommand.Path) 'out\blood-browser.exe')
}

try {
    switch ($Action) {
        'uninstall' {
            if (Test-Path $dest) { Remove-Item -Force $dest; Write-Host "Removed $dest" } else { Write-Host "Nothing to remove at $dest" }
        }
        'doctor' { exit (Invoke-Doctor) }
        'build' { Invoke-Build }
        'update' { Install-Finished }
        'install' { Install-Finished }
    }
} catch {
    Write-Error $_.Exception.Message
    exit 1
} finally {
    if (Test-Path $work) { Remove-Item -Recurse -Force $work -ErrorAction SilentlyContinue }
}
