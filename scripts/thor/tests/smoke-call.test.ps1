# Exercises the real env and adb wrappers with functions standing in for external tools.
$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path (Join-Path $PSScriptRoot '../../..')).Path
$smoke = Join-Path $repo 'scripts/thor/smoke.ps1'
$state = Join-Path $repo 'scripts/thor/.state'
foreach ($name in @('smoke-ime.txt','smoke-settings.json')) {
  if (Test-Path (Join-Path $state $name)) { throw 'Smoke state already exists' }
}
$global:smokeCalls = 0
function global:mise {
  $global:LASTEXITCODE = 0
  @{ JAVA_HOME = $repo } | ConvertTo-Json -Compress
}
function global:adb {
  $global:smokeCalls++
  $global:LASTEXITCODE = 0
  $line = $args -join ' '
  switch -Regex ($line) {
    '^shell date' { '11-10 12:00:00.000'; break }
    '^shell settings get secure default_input_method' { 'example/.Ime'; break }
    '^shell ime list -s' { 'com.google.android.inputmethod.latin/.LatinIME'; break }
    '^shell settings get' { '0'; break }
    '^logcat .*\-d' { 'PaseoDual: bottom tree engaged=true'; break }
    '^shell sha256sum' { 'fake-hash'; break }
  }
}
$artifact = Join-Path $repo 'artifacts/smoke-call-test.apk'
if (Test-Path $artifact) { throw 'Test artifact already exists' }
New-Item -ItemType Directory -Force (Split-Path $artifact) | Out-Null
Set-Content -LiteralPath $artifact -Value 'test'
try {
  $cases = @(
    @{Command='shots'; Name='test'; Out='thor-results/test'},
    @{Command='crash'}, @{Command='crash'; Clear=$true}, @{Command='cold'},
    @{Command='keys'; Value='X,DPAD_DOWN,A,B'}, @{Command='wait-log'; Value='PaseoDual'},
    @{Command='ime-en'}, @{Command='ime-restore'},
    @{Command='settings-save'}, @{Command='settings-restore'}, @{Command='apk-sha'; Apk='artifacts/smoke-call-test.apk'}
  )
  foreach ($case in $cases) {
    $before = $global:smokeCalls
    try { & $smoke @case | Out-Null }
    catch {
      # The fake device returns no display IDs; shots must stop before writing files.
      if ($case.Command -ne 'shots' -or $_.Exception.Message -ne 'Both physical displays are required') { throw }
    }
    if ($global:smokeCalls -le $before) { throw "No fake adb call for $($case.Command)" }
    Write-Host "PASS $($case.Command)"
  }
} finally {
  Remove-Item Function:global:mise, Function:global:adb -ErrorAction SilentlyContinue
  foreach ($name in @('smoke-ime.txt','smoke-settings.json')) {
    $file=Join-Path $state $name
    if (Test-Path $file) { Remove-Item -LiteralPath $file }
  }
  Remove-Item -LiteralPath $artifact -ErrorAction SilentlyContinue
  Remove-Variable -Scope Global -Name smokeCalls -ErrorAction SilentlyContinue
}
