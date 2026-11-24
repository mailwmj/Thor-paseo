[CmdletBinding()]
param(
  [Parameter(Mandatory,Position=0)][ValidateSet('shots','crash','cold','keys','wait-log','ime-en','ime-restore','settings-save','settings-restore','apk-sha')][string]$Command,
  [Parameter(Position=1)][string]$Value,
  [string]$Name, [string]$Out, [ValidateRange(1,3600)][int]$Timeout=60,
  [ValidatePattern('^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z][A-Za-z0-9_]*)+$')][string]$Package='sh.paseo.debug',
  [string]$Apk='artifacts/paseo-dogfood-arm64.apk', [switch]$Clear, [switch]$AllowSame, [switch]$DryRun
)
$ErrorActionPreference='Stop'
$root=(Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$state=Join-Path $PSScriptRoot '.state'
$adb=Join-Path $PSScriptRoot 'adb.ps1'
function Invoke-ThorAdb([string[]]$Arguments) {
  if ($DryRun) { Write-Host ('adb ' + ($Arguments -join ' ')); return }
  $result=& $adb @Arguments
  if ($LASTEXITCODE -ne 0) { throw 'adb command failed' }
  return $result
}
function Assert-PngFile([string]$Path,[string]$Label) {
  $pngMagic=[byte[]]@(0x89,0x50,0x4E,0x47,0x0D,0x0A,0x1A,0x0A)
  $pngIend=[byte[]]@(0x00,0x00,0x00,0x00,0x49,0x45,0x4E,0x44,0xAE,0x42,0x60,0x82)
  $buf=New-Object byte[] 64
  $tail=New-Object byte[] 12
  $read=0
  $tailRead=0
  $len=0
  $stream=[IO.File]::OpenRead($Path)
  try {
    $len=$stream.Length
    while ($read -lt $buf.Length) {
      $n=$stream.Read($buf,$read,$buf.Length-$read)
      if ($n -le 0) { break }
      $read+=$n
    }
    if ($len -ge 20) {
      [void]$stream.Seek(-12,[IO.SeekOrigin]::End)
      while ($tailRead -lt $tail.Length) {
        $n=$stream.Read($tail,$tailRead,$tail.Length-$tailRead)
        if ($n -le 0) { break }
        $tailRead+=$n
      }
    }
  } finally {
    $stream.Dispose()
  }
  $valid=$read -ge $pngMagic.Length
  if ($valid) {
    for ($i=0; $i -lt $pngMagic.Length; $i++) {
      if ($buf[$i] -ne $pngMagic[$i]) { $valid=$false; break }
    }
  }
  if (!$valid) {
    $preview=''
    if ($read -gt 0) {
      $rawText=[Text.Encoding]::UTF8.GetString($buf,0,$read)
      $preview=([regex]::Replace($rawText,'[\x00-\x1F\x7F]+',' ')).Trim()
      if (!$preview -or $preview -match '^[\uFFFD\s]+$') {
        $preview=[System.BitConverter]::ToString($buf,0,[math]::Min($read,16))
      }
    } else {
      $preview='<empty>'
    }
    throw "Invalid PNG screenshot for $Label (head $read bytes): $preview"
  }
  $hasIend=($len -ge 20) -and ($tailRead -eq $pngIend.Length)
  if ($hasIend) {
    for ($i=0; $i -lt $pngIend.Length; $i++) {
      if ($tail[$i] -ne $pngIend[$i]) { $hasIend=$false; break }
    }
  }
  if (!$hasIend) {
    throw "Truncated PNG screenshot for $Label (length $len bytes, missing IEND)"
  }
}
function Read-LastShotHash([string]$Path) {
  if (!(Test-Path -LiteralPath $Path -PathType Leaf)) { return $null }
  $raw=Get-Content -LiteralPath $Path -Raw -Encoding UTF8
  if ([string]::IsNullOrWhiteSpace($raw)) { return $null }
  $trimmed=$raw.TrimStart([char]0xFEFF).Trim()
  if ($trimmed -match '^([0-9a-fA-F]{64})(?:\s|$)') { return $Matches[1].ToLowerInvariant() }
  return $null
}
function Write-LastShotHash([string]$Path,[string]$Hash,[string]$FileName) {
  if (Test-Path -LiteralPath $Path -PathType Container) { throw "State path is a directory: $Path" }
  $parent=Split-Path -Parent $Path
  [void][IO.Directory]::CreateDirectory($parent)
  $tmp="$Path.tmp"
  try {
    [IO.File]::WriteAllText($tmp,"$Hash  $FileName`n",[Text.UTF8Encoding]::new($false))
    Move-Item -LiteralPath $tmp -Destination $Path -Force
  } catch {
    if (Test-Path -LiteralPath $tmp -PathType Leaf) { Remove-Item -LiteralPath $tmp -Force -ErrorAction SilentlyContinue }
    throw
  }
}
function WaitLog([string]$Pattern,[string]$Since) {
  [void][regex]::new($Pattern)
  if ($DryRun) { if ($Since) { Invoke-ThorAdb @('logcat','-d','-v','time','-T',$Since) } else { Invoke-ThorAdb @('logcat','-d','-v','time') }; Write-Host "Poll for $Pattern (timeout $Timeout seconds)"; return }
  $watch=[Diagnostics.Stopwatch]::StartNew()
  do {
    $arguments=@('logcat','-d','-v','time'); if ($Since) { $arguments+=@('-T',$Since) }
    $match=@(Invoke-ThorAdb $arguments | Where-Object { $_ -match $Pattern } | Select-Object -First 1)
    if ($match.Count) { Write-Host "Matched after $([math]::Round($watch.Elapsed.TotalSeconds,2)) seconds"; return }
    Start-Sleep -Milliseconds 500
  } while ($watch.Elapsed.TotalSeconds -lt $Timeout)
  throw "Log match timed out after $Timeout seconds"
}
$settings=@(@('global','stay_on_while_plugged_in'),@('system','screen_off_timeout'),@('system','dual_screen_display_mode'))
switch ($Command) {
 'shots' {
  if (!$Name -or !$Out -or $Name -notmatch '^[\w.-]+$' -or $Name -in @('.','..')) { throw 'Provide a simple -Name and -Out' }
  $dir=[IO.Path]::GetFullPath((Join-Path $root $Out))
  if (!$dir.StartsWith($root+[IO.Path]::DirectorySeparatorChar,[StringComparison]::OrdinalIgnoreCase)) { throw 'Output must be inside the repository' }
  $shotStateDir=Join-Path (Join-Path $root '.thor-tmp') 'state'
  $displays=@(Invoke-ThorAdb @('shell','dumpsys','SurfaceFlinger','--display-id'))
  if ($DryRun) {
    foreach ($label in @('top','bottom')) {
      $stateFile=Join-Path $shotStateDir "last-shot-$label.sha256"
      Write-Host "adb exec-out screencap -p -d <$label physical display id> > $Name-$label.png"
      Write-Host "Compare SHA256 of $Name-$label.png against $stateFile (AllowSame=$($AllowSame.IsPresent))"
    }
    break
  }
  $ids=@{}; foreach ($line in $displays) { if ($line -match '^Display (\d+) \(HWC display (\d+)\)') { $ids[$Matches[2]]=$Matches[1] } }
  if (!$ids.ContainsKey('0') -or !$ids.ContainsKey('3')) { throw 'Both physical displays are required' }
  New-Item -ItemType Directory -Force -Path $dir | Out-Null
  foreach ($pair in @(@('top','0'),@('bottom','3'))) {
    $label=$pair[0]
    $file=Join-Path $dir "$Name-$label.png"
    & $adb --thor-screenshot $file $ids[$pair[1]]
    if ($LASTEXITCODE -ne 0 -or !(Test-Path -LiteralPath $file -PathType Leaf) -or (Get-Item -LiteralPath $file).Length -eq 0) { throw "Screenshot failed for $label" }
    Assert-PngFile $file $label
  }
  $comparisons=@()
  foreach ($label in @('top','bottom')) {
    $file=Join-Path $dir "$Name-$label.png"
    $stateFile=Join-Path $shotStateDir "last-shot-$label.sha256"
    $hash=(Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash.ToLowerInvariant()
    $prevHash=Read-LastShotHash $stateFile
    $same=($null -ne $prevHash) -and ($hash -eq $prevHash)
    $relFile=$file.Substring($root.Length+1).Replace('\','/')
    $comparisons+=[pscustomobject]@{ Label=$label; Hash=$hash; PrevHash=$prevHash; Same=$same; StateFile=$stateFile; RelFile=$relFile }
  }
  if (Test-Path -LiteralPath $shotStateDir -PathType Leaf) { throw "State directory path is a file: $shotStateDir" }
  foreach ($item in $comparisons) {
    if (Test-Path -LiteralPath $item.StateFile -PathType Container) { throw "State path is a directory: $($item.StateFile)" }
  }
  $invalidLabels=@()
  foreach ($item in $comparisons) {
    $status=if ($item.Same) { 'INVALID' } else { 'OK' }
    $shortPrev=if ($null -ne $item.PrevHash) { $item.PrevHash.Substring(0,12) } else { 'none' }
    Write-Output "$($item.Label) sha256=$($item.Hash.Substring(0,12)) previous=$shortPrev $status"
    Write-LastShotHash $item.StateFile $item.Hash $item.RelFile
    if ($item.Same) { $invalidLabels+=$item.Label }
  }
  if ($invalidLabels.Count -gt 0 -and !$AllowSame) {
    throw "Screenshot unchanged for $($invalidLabels -join ', ') (evidence invalid; pass -AllowSame to allow)"
  }
 }
 'crash' {
  if ($Clear) { Invoke-ThorAdb @('logcat','-b','crash','-c'); Invoke-ThorAdb @('logcat','-b','events','-c') }
  else { $crashes=@(Invoke-ThorAdb @('logcat','-b','crash','-d') | Where-Object { $_ -notmatch '^--------- beginning of ' }); $events=@(Invoke-ThorAdb @('logcat','-b','events','-d')); if (!$DryRun) { Write-Host "Crash lines: $($crashes.Count); ANR records: $(@($events | Where-Object { $_ -match 'am_anr' }).Count)" } }
 }
 'cold' {
  $watch=[Diagnostics.Stopwatch]::StartNew()
  $date=Invoke-ThorAdb @('shell',"date '+%m-%d %H:%M:%S.000'"); $since=if ($DryRun) { '<start-time>' } else { ([string]($date | Select-Object -First 1)).Trim() }
  Invoke-ThorAdb @('shell','am','force-stop',$Package); Invoke-ThorAdb @('shell','input','keyevent','KEYCODE_WAKEUP'); Invoke-ThorAdb @('shell','am','start','-n',"$Package/.MainActivity")
  WaitLog 'PaseoDual.*bottom tree engaged=true' $since
  if (!$DryRun) { Write-Host "Cold start: $([math]::Round($watch.Elapsed.TotalSeconds,2)) seconds" }
 }
 'keys' {
  if (!$Value) { throw 'Provide a key sequence' }
  foreach ($key in $Value.Split(',')) { $key=$key.Trim().ToUpperInvariant(); if ($key -in @('A','B','X','Y','L1','R1','L2','R2','START','SELECT')) { $key="BUTTON_$key" }; if ($key -notmatch '^[A-Z0-9_]+$') { throw 'Invalid key' }; if (!$key.StartsWith('KEYCODE_')) { $key="KEYCODE_$key" }; Invoke-ThorAdb @('shell','input','keyevent',$key); if (!$DryRun) { Start-Sleep -Milliseconds 150 } }
 }
 'wait-log' { if (!$Value) { throw 'Provide a regular expression' }; WaitLog $Value '' }
 'ime-en' {
  $file=Join-Path $state 'smoke-ime.txt'; if (!$DryRun -and (Test-Path $file)) { throw 'Restore the saved IME first' }
  $original=Invoke-ThorAdb @('shell','settings','get','secure','default_input_method'); $list=@(Invoke-ThorAdb @('shell','ime','list','-s'))
  if ($DryRun) { Invoke-ThorAdb @('shell','ime','set','<english-ime>'); break }
  $english=@($list | Where-Object { $_ -match 'com\.google\.android\.inputmethod\.latin/' } | Select-Object -First 1)
  if (!$english.Count -or !$original -or $original -eq 'null') { throw 'English or original IME unavailable' }
  New-Item -ItemType Directory -Force $state | Out-Null; Set-Content -LiteralPath $file -Value $original
  Invoke-ThorAdb @('shell','ime','set',$english[0].Trim())
 }
 'ime-restore' { if ($DryRun) { Invoke-ThorAdb @('shell','ime','set','<saved-ime>') } else { $file=Join-Path $state 'smoke-ime.txt'; $v=(Get-Content -Raw $file).Trim(); if (!$v) { throw 'Saved IME is empty' }; Invoke-ThorAdb @('shell','ime','set',$v); Remove-Item -LiteralPath $file } }
 'settings-save' {
  $file=Join-Path $state 'smoke-settings.json'; if (!$DryRun -and (Test-Path $file)) { throw 'Restore saved settings first' }
  $values=@{}; foreach ($s in $settings) { $v=Invoke-ThorAdb @('shell','settings','get',$s[0],$s[1]); if (!$DryRun) { if (!$v) { throw 'Empty setting' }; $values[$s[1]]=([string]$v).Trim() } }
  if (!$DryRun) { New-Item -ItemType Directory -Force $state | Out-Null; $values | ConvertTo-Json | Set-Content $file }
 }
 'settings-restore' {
  $file=Join-Path $state 'smoke-settings.json'; if (!$DryRun) { $values=Get-Content -Raw $file | ConvertFrom-Json; foreach ($s in $settings) { if ([string]::IsNullOrWhiteSpace($values.($s[1]))) { throw 'Missing saved setting' } } }
  foreach ($s in $settings) { if ($DryRun) { Invoke-ThorAdb @('shell','settings','<put-or-delete>',$s[0],$s[1],'<saved-value>') } else { $v=$values.($s[1]); if ($v -eq 'null') { Invoke-ThorAdb @('shell','settings','delete',$s[0],$s[1]) } else { Invoke-ThorAdb @('shell','settings','put',$s[0],$s[1],$v) } } }
  if (!$DryRun) { Remove-Item -LiteralPath $file }
 }
 'apk-sha' {
  $path=[IO.Path]::GetFullPath((Join-Path $root $Apk)); $artifacts=Join-Path $root 'artifacts'
  if (!$path.StartsWith($artifacts+[IO.Path]::DirectorySeparatorChar,[StringComparison]::OrdinalIgnoreCase)) { throw 'APK must be inside artifacts' }
  Invoke-ThorAdb @('shell',"sha256sum `$(pm path $Package | sed s/package://)")
  if ($DryRun) { Write-Host 'Get-FileHash <artifact> -Algorithm SHA256' } else { (Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash }
 }
}
