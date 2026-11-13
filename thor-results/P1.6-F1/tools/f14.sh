#!/usr/bin/env bash
# F1-4：打字到一半按 HOME 再回来 ×3。用法：bash tools/f14.sh
set -uo pipefail
root="$(cd "$(dirname "$0")/../../.." && pwd)"
cd "$root"
V=thor-results/P1.6-F1
T="$V/tools"
LOG="$V/F1-4.txt"
: > "$LOG"

say() { echo "$@" >>"$LOG"; }
D()   { bash "$T/d.sh" "$@" 2>&1 | tr -d '\r'; }
shot() { bash "$T/shot.sh" "$1" >/dev/null 2>&1; say "截图 -> $1-{top,bottom}.png"; }
ime() { D "adb shell dumpsys input_method" | grep -oE "mShowRequested=(true|false)|mInputShown=(true|false)" | head -2; }

say "############ F1-4：打字到一半 HOME 再回来 ############"
for r in 1 2; do
  say ""
  say "===== 第 $r 轮 ====="
  D "adb shell am force-stop sh.paseo.debug" >/dev/null
  sleep 1
  D "adb shell am start -n sh.paseo.debug/.MainActivity" >/dev/null
  sleep 7
  D "adb shell input -d 4 tap 400 928" >/dev/null
  sleep 3
  D "adb shell input text hello" >/dev/null
  sleep 2
  say "HOME 前 IME:"; ime >>"$LOG"
  shot "F1-4-r$r-before-home"
  D "adb shell logcat -c" >/dev/null
  D "adb shell input keyevent 3" >/dev/null
  sleep 4
  say "HOME 后 IME:"; ime >>"$LOG"
  shot "F1-4-r$r-home"
  D "adb shell logcat -d -v time -s PaseoDual:*" | grep -E "surface|activity|ime " >"$V/F1-4-r$r-home-logcat.txt"
  say "HOME 段日志 -> F1-4-r$r-home-logcat.txt"; cat "$V/F1-4-r$r-home-logcat.txt" >>"$LOG"
  say "下屏 PRESENTATION 窗口数: $(D 'adb shell dumpsys window windows' | grep -c 'ty=PRESENTATION')"
  D "adb shell am start -n sh.paseo.debug/.MainActivity" >/dev/null
  sleep 5
  say "回来后 IME:"; ime >>"$LOG"
  shot "F1-4-r$r-return"
  D "adb shell logcat -d -v time -s PaseoDual:*" | grep -E "surface|activity|ime " >"$V/F1-4-r$r-return-logcat.txt"
  say "回前台段日志 -> F1-4-r$r-return-logcat.txt"; cat "$V/F1-4-r$r-return-logcat.txt" >>"$LOG"
  say "下屏 PRESENTATION 窗口数: $(D 'adb shell dumpsys window windows' | grep -c 'ty=PRESENTATION')"
  say "pid: $(D 'adb shell pidof sh.paseo.debug')"
done
echo "完成: $LOG"
