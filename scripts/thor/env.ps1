# 加载 mise 管理的工具链（Java、Android SDK、Node、adb），供 scripts/thor 下其他脚本使用。
#
# 点号引入可以改变当前会话：
#   . .\scripts\thor\env.ps1
# 直接运行则只做一次自检并打印解析结果：
#   .\scripts\thor\env.ps1
#
# 本机特有的值（mise 数据目录、HOME、Gradle 缓存目录）放在被 git 忽略的 local.ps1 里，
# 变量清单见 local.example.ps1。被跟踪的文件里不写任何本机路径。

[CmdletBinding()]
param()

$ErrorActionPreference = "Stop"

# scripts/thor/env.ps1 -> 仓库根目录
$ThorRepoRoot = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)

# 从 git bash 或别的 shell 里启动时，进程环境里没有 Windows 用户环境变量（没有 mise、Java、
# adb）。这里先铺一遍 Machine + User 环境，保证任何 shell 启动都能得到同一套环境。
$env:Path =
  [Environment]::GetEnvironmentVariable("Path", "Machine") + ";" +
  [Environment]::GetEnvironmentVariable("Path", "User")
foreach ($entry in [Environment]::GetEnvironmentVariables("User").GetEnumerator()) {
  if ($entry.Key -ne "Path") {
    Set-Item -Force -Path ("Env:" + $entry.Key) -Value $entry.Value
  }
}

# 本机覆盖率文件；缺失时用 env / local.example.ps1 里说明的变量。
$localConfig = Join-Path $PSScriptRoot "local.ps1"
if (Test-Path $localConfig) {
  . $localConfig
}

$mise = Get-Command mise -ErrorAction SilentlyContinue
if (-not $mise) {
  throw "找不到 mise。请把它装好并加进 PATH（见 docs/thor/BUILD.md 的「家里电脑」一节）。"
}

Push-Location $ThorRepoRoot
try {
  # mise 按 .mise.toml / .tool-versions 计算 JAVA_HOME、ANDROID_HOME 和 PATH。用 JSON 输出，
  # 不 eval 生成的 shell 代码。
  $miseJson = & mise env --json
  if ($LASTEXITCODE -ne 0) {
    throw "mise env --json 失败（退出码 $LASTEXITCODE）。先在仓库根目录运行 mise install 和 mise trust。"
  }
  $miseEnv = ($miseJson | Out-String) | ConvertFrom-Json
  foreach ($name in $miseEnv.PSObject.Properties.Name) {
    Set-Item -Force -Path ("Env:" + $name) -Value $miseEnv.$name
  }
} finally {
  Pop-Location
}

# mise 的 android-sdk 插件把 ANDROID_SDK_ROOT 指向真实安装目录，而 .mise.toml 把 ANDROID_HOME
# 指向同一 SDK 的目录联接。两者写法不同，Android Gradle Plugin 会直接报
# "Several environment variables ... contain different paths to the SDK" 并中止。只留 ANDROID_HOME。
Remove-Item Env:ANDROID_SDK_ROOT -ErrorAction SilentlyContinue

if (-not $env:JAVA_HOME) {
  throw "JAVA_HOME 为空：mise 没有装上 .tool-versions 里要求的 java。运行 mise install。"
}
if (-not (Get-Command adb -ErrorAction SilentlyContinue)) {
  throw "PATH 里没有 adb：mise 的 android-sdk 没有装上 platform-tools。运行 mise install。"
}

# 被点号引入时保持安静；直接运行时打印解析结果，方便排查环境问题。
if ($MyInvocation.InvocationName -ne ".") {
  Write-Host "Thor 工具链就绪"
  Write-Host "  仓库根目录: $ThorRepoRoot"
  Write-Host "  JAVA_HOME:  $env:JAVA_HOME"
  Write-Host "  ANDROID_HOME: $env:ANDROID_HOME"
  Write-Host "  adb:        $((Get-Command adb).Source)"
  Write-Host "  node:       $((Get-Command node).Source)"
}
