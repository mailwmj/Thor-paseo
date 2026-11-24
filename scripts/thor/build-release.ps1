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
$releaseConfigPath = Join-Path $ThorRepoRoot "packages\app\thor-release.json"
$releaseConfig = Get-Content -LiteralPath $releaseConfigPath -Raw | ConvertFrom-Json
$expectedVersion = $releaseConfig.version
$major, $minor, $patch = [int[]]($expectedVersion.Split("."))
$expectedCode = if ([string]::IsNullOrEmpty($env:THOR_VERSION_CODE)) {
  [string]($major * 10000 + $minor * 100 + $patch)
} else {
  [string][long]$env:THOR_VERSION_CODE
}
Set-Location $ThorRepoRoot
Invoke-ThorStep -Name "build:app-deps" -Command "npm.cmd" -Arguments @("run", "build:app-deps")
# Release gate: run app unit tests after building workspace deps and before Metro/prebuild/Gradle.
$unitLogDir = Join-Path $ThorRepoRoot "thor-results\release"
New-Item -ItemType Directory -Force -Path $unitLogDir | Out-Null
$unitLogPath = Join-Path $unitLogDir "${expectedVersion}-unit.log"
$unitNpx = (Get-Command "npx.cmd" -ErrorAction Stop).Source
Write-Host "==> app unit tests"
$savedThorDual = $env:EXPO_PUBLIC_THOR_DUAL
$savedAppVariant = $env:APP_VARIANT
$previousErrorPreference = $ErrorActionPreference
$unitExitCode = 1
try {
  Remove-Item Env:EXPO_PUBLIC_THOR_DUAL -ErrorAction SilentlyContinue
  Remove-Item Env:APP_VARIANT -ErrorAction SilentlyContinue
  Push-Location -LiteralPath (Join-Path $ThorRepoRoot "packages\app")
  try {
    $unitWriter = [System.IO.StreamWriter]::new($unitLogPath, $false, [System.Text.UTF8Encoding]::new($false))
    try {
      $ErrorActionPreference = "Continue"
      & $unitNpx "vitest" "run" "--project" "unit" 2>&1 | ForEach-Object {
        if ($_ -is [System.Management.Automation.ErrorRecord]) {
          $unitWriter.WriteLine($_.ToString())
        } else {
          $unitWriter.WriteLine([string]$_)
        }
      }
      $unitExitCode = $LASTEXITCODE
    } finally {
      $ErrorActionPreference = $previousErrorPreference
      $unitWriter.Dispose()
    }
  } finally {
    Pop-Location
  }
} finally {
  $ErrorActionPreference = $previousErrorPreference
  if ($null -eq $savedThorDual) {
    Remove-Item Env:EXPO_PUBLIC_THOR_DUAL -ErrorAction SilentlyContinue
  } else {
    $env:EXPO_PUBLIC_THOR_DUAL = $savedThorDual
  }
  if ($null -eq $savedAppVariant) {
    Remove-Item Env:APP_VARIANT -ErrorAction SilentlyContinue
  } else {
    $env:APP_VARIANT = $savedAppVariant
  }
}
$unitLines = @([System.IO.File]::ReadAllLines($unitLogPath, [System.Text.Encoding]::UTF8) | ForEach-Object {
  [regex]::Replace($_, '\x1b\[[0-9;?]*[A-Za-z]', '')
})
$testFilesLine = @($unitLines | Where-Object { $_ -match '^\s*Test Files\s+' } | Select-Object -Last 1)
$testsLine = @($unitLines | Where-Object { $_ -match '^\s*Tests\s+' } | Select-Object -Last 1)
if (($null -eq $unitExitCode) -or ($unitExitCode -ne 0)) {
  $failLines = @($unitLines | Where-Object { $_ -match '^\s*FAIL\s+' } | Select-Object -First 20)
  foreach ($line in $failLines) { Write-Host $line.TrimEnd() }
  if ($testFilesLine.Count -gt 0) { Write-Host $testFilesLine[0].Trim() }
  if ($testsLine.Count -gt 0) { Write-Host $testsLine[0].Trim() }
  if ($failLines.Count -eq 0 -and $testFilesLine.Count -eq 0 -and $testsLine.Count -eq 0) {
    foreach ($line in @($unitLines | Where-Object { -not [string]::IsNullOrWhiteSpace($_) } | Select-Object -Last 20)) {
      Write-Host $line.TrimEnd()
    }
  }
  throw "App unit tests failed (exit code $unitExitCode). Full log: $unitLogPath"
}
if ($testFilesLine.Count -eq 0 -or $testsLine.Count -eq 0) {
  throw "App unit tests exited 0 without Test Files / Tests summary. Full log: $unitLogPath"
}
$filesMatch = [regex]::Match($testFilesLine[0], '(\d+)\s+passed')
$testsMatch = [regex]::Match($testsLine[0], '(\d+)\s+passed')
$passedFiles = if ($filesMatch.Success) { [int]$filesMatch.Groups[1].Value } else { 0 }
$passedTests = if ($testsMatch.Success) { [int]$testsMatch.Groups[1].Value } else { 0 }
if (
  $passedFiles -le 0 -or
  $passedTests -le 0 -or
  $testFilesLine[0] -match '\bfailed\b' -or
  $testsLine[0] -match '\bfailed\b'
) {
  Write-Host $testFilesLine[0].Trim()
  Write-Host $testsLine[0].Trim()
  throw "App unit tests summary did not report clean pass. Full log: $unitLogPath"
}
Write-Host ("unit tests: {0} files, {1} tests passed" -f $passedFiles, $passedTests)
Clear-ThorMetroCache
Write-ThorStamp -Path (Join-Path $PSScriptRoot ".state\metro-stamp.json") -Stamp ([pscustomobject]@{
    variant = $env:APP_VARIANT
    thorDual = $env:EXPO_PUBLIC_THOR_DUAL
  })
Invoke-ThorStep -Name "clean Thor prebuild" -Command "npx.cmd" -Arguments @("expo", "prebuild", "--platform", "android", "--no-install", "--clean") -WorkingDirectory (Join-Path $ThorRepoRoot "packages\app")
Invoke-ThorStep -Name "assemble Thor release" -Command ".\gradlew.bat" -Arguments @("assembleRelease", "--parallel", "--build-cache", "-PreactNativeArchitectures=arm64-v8a") -WorkingDirectory (Join-Path $ThorRepoRoot "packages\app\android")
$sourceApk = Join-Path $ThorRepoRoot "packages\app\android\app\build\outputs\apk\release\app-release.apk"
if (-not (Test-Path -LiteralPath $sourceApk -PathType Leaf)) { throw "Release APK not found: $sourceApk" }
$buildTools = Join-Path $env:ANDROID_HOME "build-tools"
$aapt2 = Get-ChildItem -LiteralPath $buildTools -Directory |
  Where-Object { $_.Name -match '^\d+\.\d+\.\d+$' -and (Test-Path -LiteralPath (Join-Path $_.FullName "aapt2.exe")) } |
  Sort-Object { [version]$_.Name } -Descending | Select-Object -First 1
if (-not $aapt2) { throw "Android SDK build-tools with aapt2.exe not found in $buildTools" }
$badging = & (Join-Path $aapt2.FullName "aapt2.exe") dump badging $sourceApk
if ($LASTEXITCODE -ne 0) { throw "aapt2 dump badging failed (exit code $LASTEXITCODE)" }
$packageLine = @($badging | Where-Object { $_ -match '^package: ' } | Select-Object -First 1)
if ($packageLine.Count -ne 1) { throw "aapt2 did not return APK package information" }
$metadata = [regex]::Match($packageLine[0], "^package: name='([^']+)' versionCode='([^']+)' versionName='([^']+)'")
if (-not $metadata.Success) { throw "Cannot parse APK package information from aapt2" }
$actualPackage = $metadata.Groups[1].Value
$actualCode = $metadata.Groups[2].Value
$actualVersion = $metadata.Groups[3].Value
if ($actualPackage -ne "sh.paseo.thor" -or $actualVersion -ne $expectedVersion -or $actualCode -ne $expectedCode) {
  throw "Unexpected APK identity: package=$actualPackage version=$actualVersion versionCode=$actualCode (expected sh.paseo.thor $expectedVersion $expectedCode)"
}
$apkPath = Join-Path $ThorRepoRoot "artifacts\paseo-thor-${expectedVersion}.apk"
New-Item -ItemType Directory -Force -Path (Split-Path -Parent $apkPath) | Out-Null
Copy-Item -LiteralPath $sourceApk -Destination $apkPath -Force
Get-ThorApkReport -ApkPath $apkPath -RepoRoot $ThorRepoRoot
Write-Host "包名:   $actualPackage"
Write-Host "版本:   $actualVersion ($actualCode)"
