#!/usr/bin/env bash
# F1-6：焦点在下屏时注入带 repeat 的 BACK，只能返回一次。用法：bash tools/f16.sh
set -uo pipefail
root="$(cd "$(dirname "$0")/../../.." && pwd)"
cd "$root"
V=thor-results/P1.6-F1
T="$V/tools"
LOG="$V/F1-6.txt"
: > "$LOG"

say() { echo "$@" >>"$LOG"; }
D()   { bash "$T/d.sh" "$@" 2>&1 | tr -d '\r'; }
shot() { bash "$T/shot.sh" "$1" >/dev/null 2>&1; say "截图 -> $1-{top,bottom}.png"; }

say "############ F1-6：长按 BACK 只返回一次 ############"
for r in 1; do
  say ""
  say "===== 第 $r 轮 ====="
  D "adb shell am force-stop sh.paseo.debug" >/dev/null
  sleep 1
  D "adb shell am start -n sh.paseo.debug/.MainActivity" >/dev/null
  sleep 7
  D "adb shell input -d 4 tap 200 800" >/dev/null
  sleep 2
  say "注入前 mTopFocusedDisplayId: $(D 'adb shell dumpsys window' | grep -oE 'mTopFocusedDisplayId=[0-9]+')"
  D "adb shell logcat -c" >/dev/null
  D "adb shell input keyevent --longpress KEYCODE_BACK" >/dev/null
  sleep 4
  D "adb shell logcat -d -v time -s PaseoDual:*" | grep -E "key |back" >"$V/F1-6-r$r-logcat.txt"
  say "日志 -> F1-6-r$r-logcat.txt"; cat "$V/F1-6-r$r-logcat.txt" >>"$LOG"
  say "back forwarded 条数: $(grep -c 'back forwarded' "$V/F1-6-r$r-logcat.txt")"
  say "back ignored 条数: $(grep -c 'back ignored' "$V/F1-6-r$r-logcat.txt")"
  say "BACK raw down 条数: $(grep -c 'key BACK action=down' "$V/F1-6-r$r-logcat.txt")"
  say "上屏焦点: $(D 'adb shell dumpsys window displays' | grep -E 'mCurrentFocus' | head -2)"
  say "下屏窗口数: $(D 'adb shell dumpsys window windows' | grep -c 'ty=PRESENTATION')"
  say "pid: $(D 'adb shell pidof sh.paseo.debug')"
  shot "F1-6-r$r-after"
done
echo "完成: $LOG"
