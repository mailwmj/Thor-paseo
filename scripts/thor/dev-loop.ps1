# Thor 的 Metro 调试流程：编一个 debug 版装上，打通 8081，用 PoC 开关起 Metro。
# 之后改 JS 就靠 Metro 的热更新，不用再编 APK。第一次（或改了原生配置）需要编译，之后加
# -SkipBuild 直接进 Metro。
#
# 用法（PowerShell，仓库内任意目录）：
#   .\scripts\thor\dev-loop.ps1               # 编译 + 安装 + 起 Metro
#   .\scripts\thor\dev-loop.ps1 -SkipBuild    # 只起 Metro（APK 已经装过）
#   .\scripts\thor\dev-loop.ps1 -Full         # build:app-deps 和 expo prebuild 也重跑
#
# 停止：Ctrl+C 结束 Metro。设备上的应用保持运行，下次再起 Metro 后会自己重连。

[CmdletBinding()]
param(
  # 跳过 Gradle 编译和设备安装，直接起 Metro。
  [switch] $SkipBuild,
  # 忽略 stamp，build:app-deps 和 expo prebuild 都重新跑。
  [switch] $Full,
  [int] $Port = 8081
)

$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "env.ps1")
. (Join-Path $PSScriptRoot "lib.ps1")

Set-Location $ThorRepoRoot

$appVariant = "development"
$applicationId = "sh.paseo.debug"
# app.config.js 里的 scheme；dev client 的深链接要用它。
$appScheme = "paseo"

$env:APP_VARIANT = $appVariant
$env:EXPO_PUBLIC_THOR_DUAL = "1"
# Metro 是长时间前台进程，不要设 CI=1（那会关掉它的交互界面）。
Remove-Item Env:CI -ErrorAction SilentlyContinue
$env:NODE_OPTIONS = "--max-old-space-size=8192"

$metroStampPath = Join-Path $PSScriptRoot ".state\metro-stamp.json"
$metroStamp = Read-ThorStamp -Path $metroStampPath
$metroChanged = ($null -eq $metroStamp) -or ($metroStamp.variant -ne $appVariant) -or ($metroStamp.thorDual -ne $env:EXPO_PUBLIC_THOR_DUAL)

if (-not $SkipBuild) {
  $stampPath = Join-Path $PSScriptRoot ".state\build-stamp.json"
  $stamp = Read-ThorStamp -Path $stampPath
  $inputsHash = Get-ThorNativeInputsHash -RepoRoot $ThorRepoRoot
  $nativeReady = Assert-ThorPrebuildVariant -RepoRoot $ThorRepoRoot -ExpectedApplicationId $applicationId

  $depsFresh =
    (-not $Full) -and $nativeReady -and $null -ne $stamp -and
    ($stamp.inputsHash -eq $inputsHash) -and ($stamp.variant -eq $appVariant)

  if ($depsFresh) {
    if ($metroChanged) { Clear-ThorMetroCache }
    Write-Host "跳过 build:app-deps 和 expo prebuild（依赖和原生配置没变；-Full 可以强制重跑）"
  } else {
    Clear-ThorMetroCache
    Invoke-ThorStep -Name "build:app-deps" -Command "npm.cmd" -Arguments @("run", "build:app-deps")
    $prebuildArgs = @("expo", "prebuild", "--platform", "android", "--no-install")
    if ($script:ThorVariantChanged) { $prebuildArgs += "--clean" }
    Invoke-ThorStep -Name "expo prebuild (APP_VARIANT=$appVariant)" -Command "npx.cmd" `
      -Arguments $prebuildArgs `
      -WorkingDirectory (Join-Path $ThorRepoRoot "packages\app")
    Write-ThorStamp -Path $stampPath -Stamp ([pscustomobject]@{
        version    = 1
        inputsHash = $inputsHash
        variant    = $appVariant
        thorDual   = $env:EXPO_PUBLIC_THOR_DUAL
        updatedAt  = (Get-Date).ToString("o")
        lastBuild  = "dev-loop"
      })
  }

  Invoke-ThorStep -Name "gradle assembleDebug" -Command ".\gradlew.bat" `
    -Arguments @("assembleDebug", "--parallel", "--build-cache", "-PreactNativeArchitectures=arm64-v8a") `
    -WorkingDirectory (Join-Path $ThorRepoRoot "packages\app\android")

  $debugApk = Join-Path $ThorRepoRoot "packages\app\android\app\build\outputs\apk\debug\app-debug.apk"
  Invoke-ThorStep -Name "adb install -r（$applicationId debug）" -Command "adb" -Arguments @("install", "-r", $debugApk)
}

# Metro state is separate from the native build stamp: -SkipBuild must not mark
# the generated Android project as development.
if ($SkipBuild -and $metroChanged) {
  Clear-ThorMetroCache
}
Write-ThorStamp -Path $metroStampPath -Stamp ([pscustomobject]@{
    variant = $appVariant
    thorDual = $env:EXPO_PUBLIC_THOR_DUAL
  })

Invoke-ThorStep -Name "adb reverse tcp:${Port}" -Command "adb" -Arguments @("reverse", "tcp:${Port}", "tcp:${Port}")

# Metro 起来之前先别启动应用，否则 dev client 连不上会停在错误页。所以后台任务先等端口，
# 再唤醒设备并用深链接打开 dev client；Metro 本身留在前台，Ctrl+C 就能干净退出。
$adbPath = (Get-Command adb).Source
$devClientUrl = "${appScheme}://expo-development-client/?url=" + [uri]::EscapeDataString("http://localhost:$Port")
$mainActivity = "$applicationId/.MainActivity"
$launcher = Start-Job -ScriptBlock {
  param($Adb, $DevicePort, $Url, $Component)
  $deadline = (Get-Date).AddSeconds(180)
  while ($true) {
    $client = New-Object System.Net.Sockets.TcpClient
    try {
      $client.Connect("127.0.0.1", $DevicePort)
      break
    } catch {
      if ((Get-Date) -gt $deadline) {
        throw "等了 180 秒，Metro 的端口 $DevicePort 还没开始监听"
      }
      Start-Sleep -Milliseconds 500
    } finally {
      $client.Dispose()
    }
  }
  # 屏幕睡着时 am start 能成功但应用看不见，界面上什么都不会发生。
  & $Adb shell "input keyevent KEYCODE_WAKEUP"
  & $Adb shell "am start -n $Component -a android.intent.action.VIEW -d '$Url'"
} -ArgumentList $adbPath, $Port, $devClientUrl, $mainActivity

Write-Host ""
Write-Host "==> 启动 Metro（端口 ${Port}，EXPO_PUBLIC_THOR_DUAL=1）。端口就绪后会自动打开设备上的 dev client。"
Write-Host "    改 JS 保存即可热更新；Ctrl+C 结束 Metro。"
try {
  Invoke-ThorStep -Name "expo start --dev-client" -Command "npx.cmd" `
    -Arguments @("expo", "start", "--dev-client", "--port", "$Port") `
    -WorkingDirectory (Join-Path $ThorRepoRoot "packages\app")
} finally {
  # Metro 停了就把启动任务收掉，顺便把它的问题打出来，免得设备没被拉起也不吭声。
  if ($launcher) {
    foreach ($line in (Receive-Job -Job $launcher -ErrorAction SilentlyContinue)) {
      Write-Host $line
    }
    Stop-Job -Job $launcher -ErrorAction SilentlyContinue
    Remove-Job -Job $launcher -Force -ErrorAction SilentlyContinue
  }
}
