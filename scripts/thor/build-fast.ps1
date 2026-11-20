# 增量编译 release 版 Thor PoC APK（产物和包名与 build-poc.ps1 相同）。
#
# 跳过什么：依赖锁文件、Expo 配置和 packages/app 下的原生模块/配置插件都没变化时，跳过
# `build:app-deps` 和 `expo prebuild`。判断依据是 scripts/thor/.state/build-stamp.json 里记的
# 内容哈希（这个目录被 git 忽略）。
#
# 和上游 scripts/build-apk.mjs 的两点差别（那里固定 --no-daemon --max-workers=2）：
#   1. Gradle daemon 常驻，开 --parallel 和 build cache；
#   2. 只有 Metro 缓存被清掉（也就是 EXPO_PUBLIC_THOR_DUAL 换了值，或 -Full）时才删
#      generated/assets，其余情况交给 Gradle 的输入跟踪决定要不要重新打 JS bundle。
#
# 用法（PowerShell，仓库内任意目录）：
#   .\scripts\thor\build-fast.ps1          # 增量
#   .\scripts\thor\build-fast.ps1 -Full    # 忽略 stamp，所有步骤都跑

[CmdletBinding()]
param(
  # 忽略 stamp 和 variant 判断，build:app-deps 与 expo prebuild 都重新跑。
  [switch] $Full
)

$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "env.ps1")
. (Join-Path $PSScriptRoot "lib.ps1")

$started = Get-Date
Set-Location $ThorRepoRoot

$appVariant = "development"
$applicationId = "sh.paseo.debug"
$env:APP_VARIANT = $appVariant
$env:EXPO_PUBLIC_THOR_DUAL = "1"
# 和上游 build-apk.mjs 一致：watchdog 标记会进 expo 配置和 Metro 的 cacheVersion。
$env:PASEO_WATCHDOG_BUILD = "1"
$env:PASEO_DIAGNOSTIC_BUILD_TIME = (Get-Date).ToUniversalTime().ToString("o")
$env:PASEO_DIAGNOSTIC_REVISION = Get-ThorGitText -RepoRoot $ThorRepoRoot -Arguments @("rev-parse", "--short", "HEAD")
$env:NODE_OPTIONS = "--max-old-space-size=8192"
$env:CI = "1"
$env:GRADLE_OPTS =
  "-Dorg.gradle.jvmargs=-Xmx8g -XX:MaxMetaspaceSize=2048m " +
  "-Dkotlin.daemon.jvm.options=-Xmx2g -Dorg.gradle.caching=true"

$stampPath = Join-Path $PSScriptRoot ".state\build-stamp.json"
$stamp = Read-ThorStamp -Path $stampPath
$inputsHash = Get-ThorNativeInputsHash -RepoRoot $ThorRepoRoot
$nativeReady = Assert-ThorPrebuildVariant -RepoRoot $ThorRepoRoot -ExpectedApplicationId $applicationId

$depsFresh =
  (-not $Full) -and $nativeReady -and $null -ne $stamp -and
  ($stamp.inputsHash -eq $inputsHash) -and ($stamp.variant -eq $appVariant)

# EXPO_PUBLIC_THOR_DUAL 变了就必须清 Metro 缓存，否则编出来的包还带旧的内联值。
$metroStamp = Read-ThorStamp -Path (Join-Path $PSScriptRoot ".state\metro-stamp.json")
$dualChanged = ($null -eq $stamp) -or ($stamp.thorDual -ne $env:EXPO_PUBLIC_THOR_DUAL) -or
  ($null -eq $metroStamp) -or ($metroStamp.variant -ne $appVariant) -or ($metroStamp.thorDual -ne $env:EXPO_PUBLIC_THOR_DUAL)
$metroCacheCleared = $false

if ($depsFresh) {
  if ($dualChanged) {
    Clear-ThorMetroCache
    $metroCacheCleared = $true
  }
  Write-Host "跳过 build:app-deps 和 expo prebuild（依赖和原生配置没变；-Full 可以强制重跑）"
} else {
  Clear-ThorMetroCache
  $metroCacheCleared = $true
  Invoke-ThorStep -Name "build:app-deps" -Command "npm.cmd" -Arguments @("run", "build:app-deps")
  $prebuildArgs = @("expo", "prebuild", "--platform", "android", "--no-install")
  if ($script:ThorVariantChanged) { $prebuildArgs += "--clean" }
  Invoke-ThorStep -Name "expo prebuild (APP_VARIANT=$appVariant)" -Command "npx.cmd" `
    -Arguments $prebuildArgs `
    -WorkingDirectory (Join-Path $ThorRepoRoot "packages\app")
}

if ($metroCacheCleared) {
  # Metro 缓存清了，上一次打好的 JS 产物可能沿用了旧的内联值，必须重打。
  $generatedAssets = Join-Path $ThorRepoRoot "packages\app\android\app\build\generated\assets"
  if (Test-Path -LiteralPath $generatedAssets) {
    Remove-Item -LiteralPath $generatedAssets -Recurse -Force
    Write-Host "  已删掉上次的 JS 产物: packages\app\android\app\build\generated\assets"
  }
}

Write-ThorStamp -Path (Join-Path $PSScriptRoot ".state\metro-stamp.json") -Stamp ([pscustomobject]@{
    variant = $appVariant
    thorDual = $env:EXPO_PUBLIC_THOR_DUAL
  })

Invoke-ThorStep -Name "gradle assembleRelease（daemon + parallel + build cache）" `
  -Command ".\gradlew.bat" `
  -Arguments @("assembleRelease", "--parallel", "--build-cache", "-PreactNativeArchitectures=arm64-v8a") `
  -WorkingDirectory (Join-Path $ThorRepoRoot "packages\app\android")

$sourceApk = Join-Path $ThorRepoRoot "packages\app\android\app\build\outputs\apk\release\app-release.apk"
$apkPath = Join-Path $ThorRepoRoot "artifacts\paseo-dogfood-arm64.apk"
$artifactsDir = Split-Path -Parent $apkPath
if (-not (Test-Path -LiteralPath $artifactsDir)) {
  New-Item -ItemType Directory -Force -Path $artifactsDir | Out-Null
}
Copy-Item -LiteralPath $sourceApk -Destination $apkPath -Force

Get-ThorApkReport -ApkPath $apkPath -RepoRoot $ThorRepoRoot
Write-Host "耗时:   $([math]::Round(((Get-Date) - $started).TotalSeconds, 1)) 秒"

Write-ThorStamp -Path $stampPath -Stamp ([pscustomobject]@{
    version    = 1
    inputsHash = $inputsHash
    variant    = $appVariant
    thorDual   = $env:EXPO_PUBLIC_THOR_DUAL
    updatedAt  = (Get-Date).ToString("o")
    lastBuild  = "fast"
  })

Write-ThorTrackedFileReminder -RepoRoot $ThorRepoRoot
