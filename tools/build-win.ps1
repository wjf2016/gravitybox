param(
  [switch]$CoreOnly,
  [switch]$SkipBuild,
  [switch]$Verify,
  [switch]$NoInstaller
)

$ErrorActionPreference = 'Stop'
$repoRoot = Resolve-Path (Join-Path $PSScriptRoot '..')
$localCfgPath = Join-Path $repoRoot '.gravitybox.local.json'

if (Test-Path $localCfgPath) {
  $cfg = Get-Content $localCfgPath -Raw -Encoding UTF8 | ConvertFrom-Json
  if ($cfg.node22Dir -and (Test-Path $cfg.node22Dir)) {
    $env:PATH = "$($cfg.node22Dir);$env:PATH"
  }
  if ($cfg.makensisPath -and (Test-Path $cfg.makensisPath) -and -not $env:MAKENSIS_PATH) {
    $env:MAKENSIS_PATH = $cfg.makensisPath
  }
  if ($cfg.vcvars64Path -and (Test-Path $cfg.vcvars64Path) -and -not $env:VCINSTALLDIR) {
    cmd /c "call `"$($cfg.vcvars64Path)`" & set" | ForEach-Object {
      if ($_ -match '^([^=]+)=(.*)$') {
        [System.Environment]::SetEnvironmentVariable($matches[1], $matches[2], 'Process')
      }
    }
  }
}

Push-Location $repoRoot
try {
  Write-Host "[build-win] Node: $(node -v)"
  if ($CoreOnly) {
    npm run build
    exit $LASTEXITCODE
  }

  if ($Verify) {
    npm run verify
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    $pkgArgs = @('tools/package-win.mjs')
    if ($SkipBuild) { $pkgArgs += '--skip-build' }
    if (-not $NoInstaller) { $pkgArgs += '--installer' }
    node @pkgArgs
    exit $LASTEXITCODE
  }

  if (-not $SkipBuild) {
    npm run build
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
  }

  $pkgArgs = @('tools/package-win.mjs', '--skip-verify-stamp')
  if ($SkipBuild) { $pkgArgs += '--skip-build' }
  if (-not $NoInstaller) { $pkgArgs += '--installer' }
  node @pkgArgs
  exit $LASTEXITCODE
} finally {
  Pop-Location
}
