# Build the independently signed Thor release. Requires PowerShell 5.1 or later.
[CmdletBinding()]
param()
$ErrorActionPreference = "Stop"
$signing = @{}
foreach ($name in @("THOR_RELEASE_KEYSTORE", "THOR_RELEASE_KEYSTORE_PASSWORD", "THOR_RELEASE_KEY_ALIAS", "THOR_RELEASE_KEY_PASSWORD")) {
  $value = [Environment]::GetEnvironmentVariable($name)
  if ([string]::IsNullOrWhiteSpace($value)) { throw "Missing $name" }
  $signing[$name] = $value
}
$versionCodeOverride = $env:THOR_VERSION_CODE
. (Join-Path $PSScriptRoot "env.ps1")
. (Join-Path $PSScriptRoot "lib.ps1")
# env.ps1 loads user environment; preserve values provided to this process.
foreach ($name in $signing.Keys) { Set-Item -Path ("Env:" + $name) -Value $signing[$name] }
if ($null -ne $versionCodeOverride) { $env:THOR_VERSION_CODE = $versionCodeOverride }
$env:APP_VARIANT = "thor"
$env:EXPO_PUBLIC_THOR_DUAL = "1"
$env:CI = "1"
$env:NODE_OPTIONS = "--max-old-space-size=8192"
Set-Location $ThorRepoRoot
Clear-ThorMetroCache
Write-ThorStamp -Path (Join-Path $PSScriptRoot ".state\metro-stamp.json") -Stamp ([pscustomobject]@{
    variant = $env:APP_VARIANT
    thorDual = $env:EXPO_PUBLIC_THOR_DUAL
  })
Invoke-ThorStep -Name "build:app-deps" -Command "npm.cmd" -Arguments @("run", "build:app-deps")
Invoke-ThorStep -Name "clean Thor prebuild" -Command "npx.cmd" -Arguments @("expo", "prebuild", "--platform", "android", "--no-install", "--clean") -WorkingDirectory (Join-Path $ThorRepoRoot "packages\app")
Invoke-ThorStep -Name "assemble Thor release" -Command ".\gradlew.bat" -Arguments @("assembleRelease", "--parallel", "--build-cache", "-PreactNativeArchitectures=arm64-v8a") -WorkingDirectory (Join-Path $ThorRepoRoot "packages\app\android")
$apkPath = Join-Path $ThorRepoRoot "artifacts\paseo-thor-0.4.0.apk"
New-Item -ItemType Directory -Force -Path (Split-Path -Parent $apkPath) | Out-Null
Copy-Item -LiteralPath (Join-Path $ThorRepoRoot "packages\app\android\app\build\outputs\apk\release\app-release.apk") -Destination $apkPath -Force
Get-ThorApkReport -ApkPath $apkPath -RepoRoot $ThorRepoRoot
Write-Host "包名:   sh.paseo.thor"
