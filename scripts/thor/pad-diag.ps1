# 抓实体手柄按键的原始证据，给 P2-30 用。
#
# start：清空 logcat，后台同时抓 logcat、getevent -lt，并把进程号记在 .state 里。
# stop ：收掉两个后台进程，导出 dumpsys input 的设备表（只留设备名、source、keycode 布局）
#        和 getevent -i 的设备能力表，写到 -Out 目录。
#
# 用法（PowerShell，仓库内任意目录）：
#   .\scripts\thor\pad-diag.ps1 start -Out thor-results/P2-30/before
#   # 这时去设备上按一遍清单里的键
#   .\scripts\thor\pad-diag.ps1 stop
#
# 原始 dumpsys 落在被 git 忽略的 scripts/thor/.state/，结果目录里只放整理过的设备表；
# 设备序列号不进任何文件。

[CmdletBinding()]
param(
  [Parameter(Mandatory, Position = 0)][ValidateSet('start', 'stop')][string]$Mode,
  [string]$Out = 'thor-results/P2-30/capture'
)

$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "env.ps1")

Set-Location $ThorRepoRoot

$adbExe = (Get-Command adb -CommandType Application | Select-Object -First 1).Source
$stateDir = Join-Path $PSScriptRoot ".state"
$pidFile = Join-Path $stateDir "pad-diag.json"
New-Item -ItemType Directory -Force -Path $stateDir | Out-Null

# logcat 只留和按键有关的 tag：原生路由行（PaseoDual）、JS 收到的行（ReactNativeJS）、
# 输入分发（InputReader/InputDispatcher）和窗口焦点（WindowManager）。
$logTags = @("PaseoDual:V", "ReactNativeJS:V", "InputReader:V", "InputDispatcher:V", "WindowManager:V")

function Invoke-DiagAdb([string[]]$Arguments) {
  & $adbExe @Arguments
  if ($LASTEXITCODE -ne 0) { throw "adb 退出码 $LASTEXITCODE：$($Arguments -join ' ')" }
}

if ($Mode -eq 'start') {
  if (Test-Path $pidFile) {
    throw "上一次抓取还没收：先运行 .\scripts\thor\pad-diag.ps1 stop"
  }
  $outDir = [IO.Path]::GetFullPath((Join-Path $ThorRepoRoot $Out))
  if (-not $outDir.StartsWith($ThorRepoRoot, [StringComparison]::OrdinalIgnoreCase)) {
    throw "输出目录必须在仓库内：$Out"
  }
  New-Item -ItemType Directory -Force -Path $outDir | Out-Null

  Invoke-DiagAdb @("logcat", "-c")
  $logArgs = @("logcat", "-v", "time")
  foreach ($tag in $logTags) { $logArgs += @("-s", $tag) }
  $logcat = Start-Process -FilePath $adbExe -ArgumentList $logArgs `
    -RedirectStandardOutput (Join-Path $outDir "logcat.txt") -PassThru -WindowStyle Hidden
  $getevent = Start-Process -FilePath $adbExe -ArgumentList @("shell", "getevent", "-lt") `
    -RedirectStandardOutput (Join-Path $outDir "getevent.txt") -PassThru -WindowStyle Hidden

  [pscustomobject]@{
    logcat   = $logcat.Id
    getevent = $getevent.Id
    out      = $outDir
    started  = (Get-Date).ToString("o")
  } | ConvertTo-Json | Set-Content -LiteralPath $pidFile -Encoding UTF8
  Write-Host "抓取已开始，结果目录：$Out"
  Write-Host "按完清单里的键后运行：.\scripts\thor\pad-diag.ps1 stop"
  exit 0
}

if (-not (Test-Path $pidFile)) { throw "没有进行中的抓取：先用 start" }
$saved = Get-Content -LiteralPath $pidFile -Raw | ConvertFrom-Json
$outDir = [string]$saved.out
foreach ($processId in @($saved.logcat, $saved.getevent)) {
  # adb 会在自己名下再起一个子进程（logcat 的实际读取者），只杀父进程的话抓取会继续往文件里写，
  # 所以按进程树收：/T 连同子进程，/F 强制。
  if (Get-Process -Id ([int]$processId) -ErrorAction SilentlyContinue) {
    & taskkill.exe /PID $processId /T /F 2>&1 | Out-Null
  }
}
Start-Sleep -Milliseconds 500

$rawInput = Join-Path $stateDir "pad-diag-dumpsys-input.txt"
Invoke-DiagAdb @("shell", "dumpsys", "input") | Set-Content -LiteralPath $rawInput -Encoding UTF8
Invoke-DiagAdb @("shell", "getevent", "-i") | Set-Content -LiteralPath (Join-Path $outDir "getevent-devices.txt") -Encoding UTF8

# 只留设备识别用的三类行：设备名、Classes/Sources、键布局文件。其余（描述符、路径、
# 时间戳）一律不落盘。
$keep = '^\s*\d+: .+$|^\s*Classes: |^\s*Sources: |^\s*KeyLayoutFile: |^\s*Keyboard Input Mapper|^\s*Joystick Input Mapper|^\s*Device -?\d+: '
& $adbExe shell dumpsys input | Where-Object { $_ -match $keep } | Set-Content -LiteralPath (Join-Path $outDir "devices.txt") -Encoding UTF8

Remove-Item -LiteralPath $pidFile
$logLines = @(Get-Content -LiteralPath (Join-Path $outDir "logcat.txt") | Where-Object { $_ -match 'PaseoDual' }).Count
$eventLines = @(Get-Content -LiteralPath (Join-Path $outDir "getevent.txt")).Count
Write-Host "抓取结束：logcat 里 PaseoDual 行 $logLines 条，getevent 行 $eventLines 条"
Write-Host "设备表：$Out\devices.txt"
