# 完整编译 release 版 Thor PoC APK：APP_VARIANT=development（包名 sh.paseo.debug，和商店版并存）
# 且 EXPO_PUBLIC_THOR_DUAL=1。用于最终验收和发布，每次都跑完 build:app-deps、expo prebuild 和
# Gradle（走上游 scripts/build-apk.mjs，那一步固定带 --no-daemon --max-workers=2，是慢但基准的路径）。
#
# 日常增量迭代用 build-fast.ps1；改 JS 热更新用 dev-loop.ps1。
#
# 用法（PowerShell，仓库内任意目录）：
#   .\scripts\thor\build-poc.ps1

[CmdletBinding()]
param(
  # 不清 Metro 缓存。默认清掉：EXPO_PUBLIC_THOR_DUAL 是在 Metro 转换时内联的，缓存会让旧值生效。
  [switch] $KeepMetroCache,
  # 不设 EXPO_PUBLIC_THOR_DUAL，编一个与上游一致的对照 APK（V1 用）。
  [switch] $NoDual
)

$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "env.ps1")
. (Join-Path $PSScriptRoot "lib.ps1")

$started = Get-Date
Set-Location $ThorRepoRoot

$env:APP_VARIANT = "development"
if ($NoDual) {
  Remove-Item Env:EXPO_PUBLIC_THOR_DUAL -ErrorAction SilentlyContinue
} else {
  $env:EXPO_PUBLIC_THOR_DUAL = "1"
}
$env:NODE_OPTIONS = "--max-old-space-size=8192"
$env:CI = "1"
# 这台电脑资源充足，不限核也不限并发，只限制单个 JVM 的堆，避免一次编译吃光内存。
$env:GRADLE_OPTS =
  "-Dorg.gradle.jvmargs=-Xmx8g -XX:MaxMetaspaceSize=2048m " +
  "-Dkotlin.daemon.jvm.options=-Xmx2g -Dorg.gradle.caching=true"

# 上游脚本的 prebuild 不会重写已有的原生工程，variant 不一致时必须先删掉。
[void](Assert-ThorPrebuildVariant -RepoRoot $ThorRepoRoot -ExpectedApplicationId "sh.paseo.debug")

if (-not $KeepMetroCache) {
  Clear-ThorMetroCache
}

if ($NoDual) {
  # 上一次构包的 JS 产物是带 EXPO_PUBLIC_THOR_DUAL=1 的；Gradle 的 bundle 任务只看源码哈希，
  # 不认环境变量，不删就会把上一个包的内联值打进这个对照包（V1 实测踩到过）。
  $generatedAssets = Join-Path $ThorRepoRoot "packagesppndroidppuild\generatedssets"
  $mergedAssets = Join-Path $ThorRepoRoot "packagesppndroidppuild\intermediatesssetselease"
  foreach ($path in @($generatedAssets, $mergedAssets)) {
    if (Test-Path -LiteralPath $path) {
      Remove-Item -LiteralPath $path -Recurse -Force
      Write-Host "  已删掉上次的 JS 产物: $($path.Substring($ThorRepoRoot.Length + 1))"
    }
  }
}

Invoke-ThorStep -Name "build:app-deps + expo prebuild + gradle assembleRelease（上游 scripts/build-apk.mjs）" `
  -Command "npm.cmd" -Arguments @("run", "build:apk:arm64")

$apkPath = Join-Path $ThorRepoRoot "artifacts\paseo-dogfood-arm64.apk"
Get-ThorApkReport -ApkPath $apkPath -RepoRoot $ThorRepoRoot
Write-Host "耗时:   $([math]::Round(((Get-Date) - $started).TotalSeconds, 1)) 秒"

# 记录这次的输入指纹：紧接着跑 build-fast.ps1 就可以跳过依赖和 prebuild。
Write-ThorStamp -Path (Join-Path $PSScriptRoot ".state\build-stamp.json") -Stamp ([pscustomobject]@{
    version    = 1
    inputsHash = (Get-ThorNativeInputsHash -RepoRoot $ThorRepoRoot)
    variant    = $env:APP_VARIANT
    thorDual   = $env:EXPO_PUBLIC_THOR_DUAL
    updatedAt  = (Get-Date).ToString("o")
    lastBuild  = "poc"
  })

Write-ThorTrackedFileReminder -RepoRoot $ThorRepoRoot
