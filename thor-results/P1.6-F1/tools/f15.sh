#!/usr/bin/env bash
# F1-5：发送后不碰屏幕，注入 DPAD_DOWN + BUTTON_A（5 轮）。用法：bash tools/f15.sh
set -uo pipefail
root="$(cd "$(dirname "$0")/../../.." && pwd)"
cd "$root"
V=thor-results/P1.6-F1
T="$V/tools"
LOG="$V/F1-5.txt"
: > "$LOG"

say() { echo "$@" >>"$LOG"; }
D()   { bash "$T/d.sh" "$@" 2>&1 | tr -d '\r'; }
shot() { bash "$T/shot.sh" "$1" >/dev/null 2>&1; say "截图 -> $1-{top,bottom}.png"; }

say "############ F1-5：发送后首键 ############"
for r in 1 2 3; do
  say ""
  say "===== 第 $r 轮 ====="
  D "adb shell am force-stop sh.paseo.debug" >/dev/null
  sleep 1
  D "adb shell am start -n sh.paseo.debug/.MainActivity" >/dev/null
  sleep 7
  D "adb shell input -d 4 tap 400 928" >/dev/null
  sleep 3
  D "adb shell input text hi" >/dev/null
  sleep 1
  D "adb shell input -d 4 tap 1088 440" >/dev/null
  sleep 3
  shot "F1-5-r$r-after-send"
  D "adb shell dumpsys input_method" | grep -E "mShowRequested|mInputShown|mCurTokenDisplayId" >>"$LOG"
  D "adb shell logcat -c" >/dev/null
  D "adb shell input keyevent 20" >/dev/null
  sleep 1
  D "adb shell input keyevent 96" >/dev/null
  sleep 2
  D "adb shell logcat -d -v time -s PaseoDual:*" | grep -E "key " >"$V/F1-5-r$r-logcat.txt"
  say "日志 -> F1-5-r$r-logcat.txt"; cat "$V/F1-5-r$r-logcat.txt" >>"$LOG"
  say "DPAD_DOWN down/up 条数: $(grep -c 'key DPAD_DOWN action=down' "$V/F1-5-r$r-logcat.txt")/$(grep -c 'key DPAD_DOWN action=up' "$V/F1-5-r$r-logcat.txt")"
  say "BUTTON_A down/up 条数: $(grep -c 'key BUTTON_A action=down' "$V/F1-5-r$r-logcat.txt")/$(grep -c 'key BUTTON_A action=up' "$V/F1-5-r$r-logcat.txt")"
  say "synthetic 条数: $(grep -c 'synthetic=true' "$V/F1-5-r$r-logcat.txt")"
  say "pid: $(D 'adb shell pidof sh.paseo.debug')  am_anr: $(D 'adb shell logcat -b events -d' | grep -c am_anr)"
  shot "F1-5-r$r-after-keys"
done
echo "完成: $LOG"
