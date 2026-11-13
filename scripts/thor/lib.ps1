# build-fast.ps1 / dev-loop.ps1 共用的步骤：外部命令调用、原生配置哈希、stamp 文件、
# Metro 缓存、结果打印。由脚本点号引入，不单独运行。

# 原生配置输入：依赖锁文件、Expo 配置，以及 packages/app 下参与 prebuild 的本地模块和配置插件。
$ThorNativeInputPaths = @(
  "package-lock.json",
  "packages/app/app.config.js",
  "packages/app/metro.config.cjs"
)

# 调用外部程序并返回退出码。
# PS 5.1 会把外部程序的 stderr 变成 ErrorRecord，脚本开着 $ErrorActionPreference = "Stop" 时
# 只要输出被重定向（比如 .\build-fast.ps1 | Tee-Object log），编译过程中的正常警告就会变成
# 致命错误。所以在函数作用域里临时放宽，stderr 当普通输出打出来，退出码交给调用方判断。
function Invoke-ThorNative {
  param(
    [Parameter(Mandatory = $true)][string] $Command,
    [string[]] $Arguments = @(),
    [string] $WorkingDirectory
  )

  $previousPreference = $ErrorActionPreference
  $ErrorActionPreference = "Continue"
  try {
    if ($WorkingDirectory) {
      Push-Location -LiteralPath $WorkingDirectory
    }
    try {
      & $Command @Arguments 2>&1 | ForEach-Object {
        if ($_ -is [System.Management.Automation.ErrorRecord]) {
          Write-Host $_.ToString()
        } else {
          Write-Output $_
        }
      }
      # 退出码留在 $LASTEXITCODE 里（函数不返回值：输出要原样流给调用方）。
    } finally {
      if ($WorkingDirectory) {
        Pop-Location
      }
    }
  } finally {
    $ErrorActionPreference = $previousPreference
  }
}

function Invoke-ThorStep {
  param(
    [Parameter(Mandatory = $true)][string] $Name,
    [Parameter(Mandatory = $true)][string] $Command,
    [string[]] $Arguments = @(),
    [string] $WorkingDirectory
  )

  Write-Host "==> $Name"
  Invoke-ThorNative -Command $Command -Arguments $Arguments -WorkingDirectory $WorkingDirectory
  $exitCode = $LASTEXITCODE
  if ($exitCode -ne 0) {
    throw "$Name 失败（退出码 $exitCode）"
  }
}

# 依赖和原生配置的指纹。用文件内容算，所以未提交的改动也会让 stamp 失效。
# 只看会影响 expo prebuild 输出的文件：锁文件、Expo 配置、配置插件，以及本地原生模块里
# 声明给 autolinking 的那几个文件。Kotlin/C++ 源码不在里面——改了它们由 Gradle 增量处理，
# 不需要重新 prebuild（改一行 Kotlin 就重跑 prebuild 会让快速迭代慢一倍）。
function Get-ThorNativeInputsHash {
  param([Parameter(Mandatory = $true)][string] $RepoRoot)

  $moduleConfigFiles = & git -C $RepoRoot ls-files -- packages/app/modules
  if ($LASTEXITCODE -ne 0) {
    throw "git ls-files 失败（退出码 $LASTEXITCODE）"
  }
  $moduleConfigFiles = $moduleConfigFiles | Where-Object {
    $name = Split-Path -Leaf $_
    $name -eq "expo-module.config.json" -or $name -eq "app.plugin.js" -or $name -eq "package.json"
  }
  $pluginFiles = & git -C $RepoRoot ls-files -- packages/app/plugins
  if ($LASTEXITCODE -ne 0) {
    throw "git ls-files 失败（退出码 $LASTEXITCODE）"
  }

  $sha = [System.Security.Cryptography.SHA256]::Create()
  try {
    $lines = New-Object System.Text.StringBuilder
    foreach ($rel in (@($ThorNativeInputPaths) + @($moduleConfigFiles) + @($pluginFiles) | Sort-Object -Unique)) {
      $full = Join-Path $RepoRoot ($rel -replace "/", "\")
      if (-not (Test-Path -LiteralPath $full)) {
        [void]$lines.AppendLine("$rel <missing>")
        continue
      }
      $hash = [System.BitConverter]::ToString($sha.ComputeHash([System.IO.File]::ReadAllBytes($full)))
      [void]$lines.AppendLine("$rel $hash")
    }
    return [System.BitConverter]::ToString(
      $sha.ComputeHash([System.Text.Encoding]::UTF8.GetBytes($lines.ToString()))
    )
  } finally {
    $sha.Dispose()
  }
}

# git 没有输出时（比如工作区干净时的 git status）返回空字符串。直接
# (& git ...).Trim() 在输出为空时会抛 "不能在 Null 值表达式上调用方法"。
function Get-ThorGitText {
  param(
    [Parameter(Mandatory = $true)][string] $RepoRoot,
    [Parameter(Mandatory = $true)][string[]] $Arguments
  )

  $output = & git -C $RepoRoot @Arguments
  if ($LASTEXITCODE -ne 0) {
    throw "git $($Arguments -join ' ') 失败（退出码 $LASTEXITCODE）"
  }
  if ($null -eq $output) {
    return ""
  }
  return ($output | Out-String).Trim()
}

function Read-ThorStamp {
  param([Parameter(Mandatory = $true)][string] $Path)

  if (-not (Test-Path -LiteralPath $Path)) {
    return $null
  }
  try {
    return (Get-Content -LiteralPath $Path -Raw) | ConvertFrom-Json
  } catch {
    # stamp 损坏等价于没有 stamp：全量跑一遍，然后重写。
    return $null
  }
}

function Write-ThorStamp {
  param(
    [Parameter(Mandatory = $true)][string] $Path,
    [Parameter(Mandatory = $true)] $Stamp
  )

  $dir = Split-Path -Parent $Path
  if (-not (Test-Path -LiteralPath $dir)) {
    New-Item -ItemType Directory -Force -Path $dir | Out-Null
  }
  $Stamp | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath $Path -Encoding utf8
}

# Metro 的转换缓存默认在系统临时目录；EXPO_PUBLIC_* 是在转换时内联的，值变了必须清掉。
function Clear-ThorMetroCache {
  $cache = Join-Path $env:TEMP "metro-cache"
  if (Test-Path -LiteralPath $cache) {
    Remove-Item -LiteralPath $cache -Recurse -Force
    Write-Host "  已清掉 Metro 缓存: $cache"
  } else {
    Write-Host "  Metro 缓存本来就是空的: $cache"
  }
}

# 生成的原生工程是按某个 APP_VARIANT 预生成的；variant 变了必须先删掉重建，否则包名不会更新。
function Assert-ThorPrebuildVariant {
  param(
    [Parameter(Mandatory = $true)][string] $RepoRoot,
    [Parameter(Mandatory = $true)][string] $ExpectedApplicationId
  )

  $gradleFile = Join-Path $RepoRoot "packages\app\android\app\build.gradle"
  if (-not (Test-Path -LiteralPath $gradleFile)) {
    return $false
  }
  $match = Select-String -LiteralPath $gradleFile -Pattern "applicationId\s+'([^']+)'" | Select-Object -First 1
  if (-not $match) {
    return $false
  }
  $actual = $match.Matches[0].Groups[1].Value
  if ($actual -ne $ExpectedApplicationId) {
    throw @"
packages\app\android 是给 '$actual' 预生成的，这次需要 '$ExpectedApplicationId'。
先删掉生成的原生工程再重跑（它完全由 expo prebuild 生成）：

  npm run android:clear --workspace=`@getpaseo/app

"@
  }
  return $true
}

function Get-ThorApkReport {
  param(
    [Parameter(Mandatory = $true)][string] $ApkPath,
    [Parameter(Mandatory = $true)][string] $RepoRoot
  )

  if (-not (Test-Path -LiteralPath $ApkPath)) {
    throw "找不到 APK: $ApkPath"
  }
  $item = Get-Item -LiteralPath $ApkPath
  $hash = (Get-FileHash -LiteralPath $ApkPath -Algorithm SHA256).Hash.ToLowerInvariant()
  $commit = Get-ThorGitText -RepoRoot $RepoRoot -Arguments @("rev-parse", "--short", "HEAD")
  if (Get-ThorGitText -RepoRoot $RepoRoot -Arguments @("status", "--porcelain", "--untracked-files=no")) {
    $commit = "$commit-dirty"
  }

  Write-Host ""
  Write-Host "APK:    $($item.FullName)"
  Write-Host "大小:   $([math]::Round($item.Length / 1MB, 2)) MiB ($($item.Length) 字节)"
  Write-Host "sha256: $hash"
  Write-Host "提交:   $commit"
}

# 编译不该改动被跟踪的文件。结束时列出来，提醒不要顺手提交。
function Write-ThorTrackedFileReminder {
  param([Parameter(Mandatory = $true)][string] $RepoRoot)

  $dirty = & git -C $RepoRoot status --porcelain --untracked-files=no
  if ($LASTEXITCODE -ne 0) {
    return
  }
  if ($dirty) {
    Write-Host ""
    Write-Host "注意：工作区里有被跟踪的文件被改动（编译不该改它们），不要顺手提交："
    $dirty | ForEach-Object { Write-Host "  $_" }
  }
}
