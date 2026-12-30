# Install both halves of the Windows workflow:
#   1. the native Windows CLI (html, text, markdown, links, eval, screenshot, pdf)
#   2. the Linux binary inside WSL 2 (serve --cdp, serve --webdriver, mcp, run, agent)
# and the WSL-side helper used by start-cdp.ps1 / stop-cdp.ps1.
# Usage: powershell -NoProfile -ExecutionPolicy Bypass -File install-workflow.ps1 [-Distro name] [-SkipNative] [-SkipWsl]
param(
    [string]$Distro = "",
    [switch]$SkipNative,
    [switch]$SkipWsl,
    [string]$HelperPath = "/usr/local/bin/blood-cdp"
)
$ErrorActionPreference = 'Stop'
$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot '../../..')).Path
$wslPrefix = @()
if ($Distro) { $wslPrefix += @('-d', $Distro) }

if (-not $SkipNative) {
    $native = Join-Path $env:LOCALAPPDATA 'Programs\Blood Browser\blood-browser.exe'
    if (Test-Path $native) {
        Write-Output "Native CLI already installed: $native"
    } else {
        Write-Output "Installing native Windows CLI..."
        & powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $repoRoot 'install.ps1') -AddToPath
        if ($LASTEXITCODE -ne 0) { throw "install.ps1 failed with exit code $LASTEXITCODE" }
    }
}

if (-not $SkipWsl) {
    $hasWsl = & wsl.exe @wslPrefix -- sh -c 'test -x /usr/local/bin/blood-browser && echo yes || echo no'
    if (($hasWsl | Out-String).Trim() -ne 'yes') {
        Write-Output "Installing Linux binary inside WSL 2..."
        Get-Content -Raw -LiteralPath (Join-Path $repoRoot 'install.sh') | & wsl.exe @wslPrefix -- sh
        if ($LASTEXITCODE -ne 0) { throw "WSL install.sh failed with exit code $LASTEXITCODE" }
    } else {
        Write-Output "WSL binary already installed: /usr/local/bin/blood-browser"
    }
    Write-Output "Installing WSL helper $HelperPath ..."
    $helperSrc = Get-Content -Raw -LiteralPath (Join-Path $PSScriptRoot 'blood-cdp.sh')
    # PowerShell pipelines may rewrite newlines; strip CR on the WSL side so /bin/sh stays happy.
    $helperSrc | & wsl.exe @wslPrefix -- sh -c "cat > '$HelperPath.tmp' && tr -d '\r' < '$HelperPath.tmp' > '$HelperPath' && rm -f '$HelperPath.tmp' && chmod +x '$HelperPath'"
    if ($LASTEXITCODE -ne 0) { throw "Failed to install $HelperPath" }
}

if (-not $SkipNative) {
    & (Join-Path $env:LOCALAPPDATA 'Programs\Blood Browser\blood-browser.exe') version
}
if (-not $SkipWsl) {
    & wsl.exe @wslPrefix --exec /usr/local/bin/blood-browser version
}
Write-Output "Done. Start a CDP server with: powershell -File `"$PSScriptRoot\start-cdp.ps1`" -Port 9222"
