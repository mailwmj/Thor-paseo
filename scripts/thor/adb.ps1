# 加载 Thor 工具链后执行 adb。参数原样传给 adb，退出码保持一致。
#
# 用法（PowerShell，仓库内任意目录）：
#   .\scripts\thor\adb.ps1 devices
#   .\scripts\thor\adb.ps1 install -r artifacts\paseo-dogfood-arm64.apk
#   .\scripts\thor\adb.ps1 shell dumpsys window
#   .\scripts\thor\adb.ps1 shell "logcat -d -v time -s PaseoDual:*"
#   .\scripts\thor\adb.ps1 exec-out screencap -p -d <displayId>
#
# 参数用 $args 接收，所以 -r、-d、-s 这类以减号开头的 adb 参数不会被 PowerShell 当成脚本参数。
# 需要把整条设备命令当成一个参数时要加引号（adb 按空格拼接 shell 之后的参数）。

$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "env.ps1")

if ($args.Count -eq 0) {
  throw "用法: .\scripts\thor\adb.ps1 <adb 参数>，例如 devices 或 shell dumpsys window"
}

if ($args[0] -eq "--thor-screenshot") {
  if ($args.Count -ne 3 -or $args[2] -notmatch '^\d+$') { throw "Invalid screenshot arguments" }
  $info = New-Object System.Diagnostics.ProcessStartInfo
  # PATH 里可能有不止一个 adb.exe；`& adb` 用第一个，这里也要用第一个，否则取到的是数组。
  $info.FileName = (Get-Command adb -CommandType Application | Select-Object -First 1).Source
  $info.Arguments = "exec-out screencap -p -d $($args[2])"
  $info.UseShellExecute = $false
  $info.RedirectStandardOutput = $true
  $info.CreateNoWindow = $true
  $process = [Diagnostics.Process]::Start($info)
  $stream = [IO.File]::Create($args[1])
  try { $process.StandardOutput.BaseStream.CopyTo($stream) } finally { $stream.Dispose() }
  $process.WaitForExit()
  exit $process.ExitCode
}

& adb @args
exit $LASTEXITCODE
