# 加载 Thor 工具链后在 packages/app/android 下执行 Gradle。参数原样传给 gradlew.bat。
#
# 用法（PowerShell，仓库内任意目录）：
#   .\scripts\thor\gradle.ps1 --version
#   .\scripts\thor\gradle.ps1 assembleDebug
#   .\scripts\thor\gradle.ps1 assembleRelease --parallel --build-cache -PreactNativeArchitectures=arm64-v8a
#
# 参数用 $args 接收，所以 --parallel、-PreactNativeArchitectures=... 这类以减号开头的参数
# 不会被 PowerShell 当成脚本参数（旧脚本 artifacts\*.ps1 里踩过这个坑）。

$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "env.ps1")

if ($args.Count -eq 0) {
  throw "用法: .\scripts\thor\gradle.ps1 <Gradle 参数>，例如 --version 或 assembleDebug"
}

$androidDir = Join-Path $ThorRepoRoot "packages\app\android"
if (-not (Test-Path -LiteralPath (Join-Path $androidDir "gradlew.bat"))) {
  throw "找不到 packages\app\android\gradlew.bat：先跑一次 scripts\thor\build-poc.ps1（或 build-fast.ps1）生成原生工程。"
}

Push-Location -LiteralPath $androidDir
try {
  & .\gradlew.bat @args
  $exitCode = $LASTEXITCODE
} finally {
  Pop-Location
}
exit $exitCode
