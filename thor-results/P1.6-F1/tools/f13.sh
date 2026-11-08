#!/usr/bin/env bash
# F1-3：键盘已打开时再点输入框 ×3、快速连点 5 次 ×3、下屏→上屏→下屏 ×3。用法：bash tools/f13.sh
set -uo pipefail
root="$(cd "$(dirname "$0")/../../.." && pwd)"
cd "$root"
V=thor-results/P1.6-F1
T="$V/tools"
LOG="$V/F1-3.txt"
: > "$LOG"

say() { echo "$@" >>"$LOG"; }
D()   { bash "$T/d.sh" "$@" 2>&1 | tr -d '\r'; }
shot() { bash "$T/shot.sh" "$1" >/dev/null 2>&1; say "截图 -> $1-{top,bottom}.png"; }
ime() { D "adb shell dumpsys input_method" | grep -oE "mShowRequested=(true|false)|mInputShown=(true|false)|mCurTokenDisplayId=[0-9]+" | head -3; }
boot() {
  D "adb shell am force-stop sh.paseo.debug" >/dev/null
  sleep 1
  D "adb shell am start -n sh.paseo.debug/.MainActivity" >/dev/null
  sleep 7
}
restarts() { grep -c "ime client claimed" "$1" 2>/dev/null || echo 0; }

say "############ F1-3 ############"
for r in 1; do
  say ""
  say "===== E1 键盘已打开时再点输入框 ====="
  boot
  D "adb shell logcat -c" >/dev/null
  D "adb shell input -d 4 tap 400 928" >/dev/null
  sleep 3
  say "前置条件：点一次输入框后键盘是否打开（应为 true）:"; ime >>"$LOG"
  D "adb shell input text hello" >/dev/null
  sleep 1
  shot "F1-3-e1-typed"
  say "点前 IME:"; ime >>"$LOG"
  D "adb shell logcat -c" >/dev/null
  D "adb shell input -d 4 tap 400 428" >/dev/null
  sleep 2
  say "再点后 IME:"; ime >>"$LOG"
  D "adb shell logcat -d -v time -s PaseoDual:*" | grep -E "ime " >"$V/F1-3-e1-logcat.txt"
  say "重新认领次数: $(restarts "$V/F1-3-e1-logcat.txt")"
  shot "F1-3-e1-retap"

  for e in 1 2; do
    say ""
    say "===== E2 快速连点输入框 5 次（第 $e 次）====="
    boot
    D "adb shell logcat -c" >/dev/null
    for i in 1 2 3 4 5; do
      D "adb shell input -d 4 tap 400 928" >/dev/null
      sleep 0.1
    done
    sleep 3
    say "连点后 IME:"; ime >>"$LOG"
    D "adb shell logcat -d -v time -s PaseoDual:*" | grep -E "ime |surface " >"$V/F1-3-e2-$e-logcat.txt"
    say "重新认领次数: $(restarts "$V/F1-3-e2-$e-logcat.txt")"
    say "surface 重挂载行数: $(grep -c 'surface mounted' "$V/F1-3-e2-$e-logcat.txt")"
    say "am_anr 行数: $(D 'adb shell logcat -b events -d' | grep -c am_anr)"
    shot "F1-3-e2-$e-taps"
  done

  say ""
  say "===== E3 下屏 → 上屏 → 下屏 ====="
  boot
  say "步骤 1 点下屏输入框:"; D "adb shell input -d 4 tap 400 928" >/dev/null; sleep 3
  ime >>"$LOG"; shot "F1-3-e3-step1"
  say "步骤 2 点上屏空白:"; D "adb shell input -d 0 tap 150 400" >/dev/null; sleep 2
  ime >>"$LOG"; shot "F1-3-e3-step2"
  say "步骤 3 再点下屏输入框:"; D "adb shell input -d 4 tap 400 928" >/dev/null; sleep 3
  ime >>"$LOG"; shot "F1-3-e3-step3"
  say "mTopFocusedDisplayId: $(D 'adb shell dumpsys window' | grep -oE 'mTopFocusedDisplayId=[0-9]+')"
  D "adb shell logcat -d -v time -s PaseoDual:*" | grep -E "ime |surface " >"$V/F1-3-e3-logcat.txt"
done
echo "完成: $LOG"
