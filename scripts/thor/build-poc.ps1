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
  [switch] $KeepMetroCache
)

$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "env.ps1")
. (Join-Path $PSScriptRoot "lib.ps1")

$started = Get-Date
Set-Location $ThorRepoRoot

$env:APP_VARIANT = "development"
$env:EXPO_PUBLIC_THOR_DUAL = "1"
$env:NODE_OPTIONS = "--max-old-space-size=8192"
$env:CI = "1"
# 这台电脑资源充足，不限核也不限并发，只限制单个 JVM 的堆，避免一次编译吃光内存。
$env:GRADLE_OPTS =
  "-Dorg.gradle.jvmargs=-Xmx8g -XX:MaxMetaspaceSize=2048m " +
  "-Dkotlin.daemon.jvm.options=-Xmx2g -Dorg.gradle.caching=true"

# 上游脚本的 prebuild 不会重写已有的原生工程，variant 不一致时必须先删掉。
[void](Assert-ThorPrebuildVariant -RepoRoot $ThorRepoRoot -ExpectedApplicationId "sh.paseo.debug")

if ($script:ThorVariantChanged) {
  Invoke-ThorStep -Name "clean Android variant" -Command "npx.cmd" -Arguments @("expo", "prebuild", "--platform", "android", "--no-install", "--clean") -WorkingDirectory (Join-Path $ThorRepoRoot "packages\app")
}

$metroStamp = Read-ThorStamp -Path (Join-Path $PSScriptRoot ".state\metro-stamp.json")
$metroChanged = ($null -eq $metroStamp) -or ($metroStamp.variant -ne $env:APP_VARIANT) -or ($metroStamp.thorDual -ne $env:EXPO_PUBLIC_THOR_DUAL)
if (-not $KeepMetroCache -or $script:ThorVariantChanged -or $metroChanged) {
  Clear-ThorMetroCache
}

Write-ThorStamp -Path (Join-Path $PSScriptRoot ".state\metro-stamp.json") -Stamp ([pscustomobject]@{
    variant = $env:APP_VARIANT
    thorDual = $env:EXPO_PUBLIC_THOR_DUAL
  })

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
