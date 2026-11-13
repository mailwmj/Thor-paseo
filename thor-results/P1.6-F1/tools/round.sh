#!/usr/bin/env bash
# F1-1：规格 P1.5 的 A1–A10 回归（A2–A9 每轮重复一次）。用法：bash tools/round.sh <轮次>
set -uo pipefail
r="${1:?round number}"
root="$(cd "$(dirname "$0")/../../.." && pwd)"
cd "$root"
V=thor-results/P1.6-F1
T="$V/tools"
LOG="$V/A-round$r.txt"
: > "$LOG"

say() { echo "$@" >>"$LOG"; }
D()   { bash "$T/d.sh" "$@" 2>&1 | tr -d '\r'; }
run() { say "--- \$ adb $* (device $(D 'adb shell date +%H:%M:%S'))"; D "adb $*" >>"$LOG"; }
shot() { bash "$T/shot.sh" "$1" >/dev/null 2>&1; say "截图 -> $1-{top,bottom}.png"; }
pres_block() { awk '/Window #[0-9]+ Window\{(.*) u0 sh\.paseo\.debug\}:/{inblock=1} inblock{print} inblock&&/keepClearAreas:/{exit}'; }
ime_block() { awk '/Window #[0-9]+ Window\{(.*) u0 InputMethod\}:/{inblock=1; print ""} inblock{print} inblock&&/keepClearAreas:/{inblock=0}'; }
pres_count() { D "adb shell dumpsys window windows" | pres_block | grep -c "ty=PRESENTATION" || true; }
focus_dump() {
  D "adb shell dumpsys window displays" | grep -E "Display: mDisplayId|mCurrentFocus" >>"$LOG"
  say "mTopFocusedDisplayId: $(D 'adb shell dumpsys window' | grep -oE 'mTopFocusedDisplayId=[0-9]+')"
}

say "############ P1.6-F1 第 $r 轮（A1–A10）############"
say "## 冷启动"
run "shell am force-stop sh.paseo.debug"
sleep 1
run "shell am start -n sh.paseo.debug/.MainActivity"
sleep 7
say "## pid: $(D 'adb shell pidof sh.paseo.debug')"

say ""
say "## A1 启动布局 + 下屏 PRESENTATION 窗口 flags"
shot "A1-r$r"
D "adb shell dumpsys window windows" | pres_block >"$V/A1-r$r-window-flags.txt"
say "A1 窗口块 -> A1-r$r-window-flags.txt"; cat "$V/A1-r$r-window-flags.txt" >>"$LOG"
grep -q NOT_FOCUSABLE "$V/A1-r$r-window-flags.txt" && say "A1 结果: fl 中含 NOT_FOCUSABLE" || say "A1 结果: fl 中不含 NOT_FOCUSABLE"
focus_dump

say ""
say "## A2 点下屏输入框（400,928）"
run "shell input -d 4 tap 400 928"
sleep 3
D "adb shell dumpsys input_method" >"$V/A2-r$r-ime.txt"
D "adb shell dumpsys window windows" | ime_block >"$V/A2-r$r-ime-window.txt"
grep -E "mCurClient|mCurFocusedWindow|mCurTokenDisplayId|mShowRequested|mInFullscreenMode" "$V/A2-r$r-ime.txt" >>"$LOG"
grep -E "mDisplayId=|touchable region=" "$V/A2-r$r-ime-window.txt" >>"$LOG"
shot "A2-r$r"

say ""
say "## A3 输入 hello + 点发送"
run "shell input text hello"
sleep 1
shot "A3-r$r-typed"
run "shell input -d 4 tap 1088 440"
sleep 3
shot "A3-r$r-sent"

say ""
say "## A4 输入框聚焦时注入 BUTTON_A + DPAD_DOWN，再 input text x"
run "shell input -d 4 tap 400 928"
sleep 3
D "adb shell logcat -c"
run "shell input keyevent 96"
sleep 1
run "shell input keyevent 20"
sleep 1
D "adb shell logcat -d -v time -s PaseoDual:*" | grep -E "key |ime " >"$V/A4-r$r-logcat.txt"
say "A4 日志 -> A4-r$r-logcat.txt"; cat "$V/A4-r$r-logcat.txt" >>"$LOG"
run "shell input text x"
sleep 1
shot "A4-r$r-typed-x"

say ""
say "## A5 发送后不触摸，注入 DPAD_DOWN + BUTTON_A"
run "shell input -d 4 tap 1088 440"
sleep 3
shot "A5-r$r-after-send"
D "adb shell logcat -c"
run "shell input keyevent 20"
sleep 1
run "shell input keyevent 96"
sleep 2
D "adb shell logcat -d -v time -s PaseoDual:*" | grep -E "key |ime " >"$V/A5-r$r-logcat.txt"
say "A5 日志 -> A5-r$r-logcat.txt"; cat "$V/A5-r$r-logcat.txt" >>"$LOG"
say "A5 pid 存活: $(D 'adb shell pidof sh.paseo.debug')"
shot "A5-r$r-after-keys"

say ""
say "## A6 点上屏空白（150,400）后注入 BUTTON_A"
run "shell input -d 0 tap 150 400"
sleep 2
D "adb shell logcat -c"
run "shell input keyevent 96"
sleep 2
D "adb shell logcat -d -v time -s PaseoDual:*" | grep -E "key " >"$V/A6-r$r-logcat.txt"
say "A6 日志 -> A6-r$r-logcat.txt"; cat "$V/A6-r$r-logcat.txt" >>"$LOG"
focus_dump
shot "A6-r$r"

say ""
say "## A7 点下屏空白（200,800）后注入 BUTTON_A"
run "shell input -d 4 tap 200 800"
sleep 2
D "adb shell logcat -c"
run "shell input keyevent 96"
sleep 2
D "adb shell logcat -d -v time -s PaseoDual:*" | grep -E "key " >"$V/A7-r$r-logcat.txt"
say "A7 日志 -> A7-r$r-logcat.txt"; cat "$V/A7-r$r-logcat.txt" >>"$LOG"
focus_dump
shot "A7-r$r"

say ""
say "## A8 焦点在下屏时注入 KEYCODE_BACK"
say "注入前:"; focus_dump
D "adb shell logcat -c"
run "shell input keyevent 4"
sleep 3
D "adb shell logcat -d -v time -s PaseoDual:*" | grep -E "key |back" >"$V/A8-r$r-logcat.txt"
say "A8 日志 -> A8-r$r-logcat.txt"; cat "$V/A8-r$r-logcat.txt" >>"$LOG"
say "A8 后下屏窗口数: $(pres_count)"
say "A8 后 pid: $(D 'adb shell pidof sh.paseo.debug')"
focus_dump
shot "A8-r$r"

say ""
say "## A8 对照：焦点在上屏时注入 KEYCODE_BACK"
run "shell am start -n sh.paseo.debug/.MainActivity"
sleep 5
run "shell input -d 0 tap 150 400"
sleep 2
say "注入前:"; focus_dump
D "adb shell logcat -c"
run "shell input keyevent 4"
sleep 3
D "adb shell logcat -d -v time -s PaseoDual:*" | grep -E "key |back" >"$V/A8top-r$r-logcat.txt"
say "A8(top) 日志 -> A8top-r$r-logcat.txt"; cat "$V/A8top-r$r-logcat.txt" >>"$LOG"
focus_dump
say "A8(top) 后下屏窗口数: $(pres_count)"
shot "A8top-r$r"

say ""
say "## A9 焦点在下屏时注入 BUTTON_B"
run "shell am start -n sh.paseo.debug/.MainActivity"
sleep 5
run "shell input -d 4 tap 200 800"
sleep 2
D "adb shell logcat -c"
run "shell input keyevent 97"
sleep 2
D "adb shell logcat -d -v time -s PaseoDual:*" | grep -E "key " >"$V/A9-r$r-logcat.txt"
say "A9 日志 -> A9-r$r-logcat.txt"; cat "$V/A9-r$r-logcat.txt" >>"$LOG"
say "A9 后下屏窗口数: $(pres_count)"
say "A9 pid 存活: $(D 'adb shell pidof sh.paseo.debug')"
focus_dump
shot "A9-r$r"

say ""
say "## 本轮 ANR / 崩溃快照"
D "adb shell logcat -b events -d" | grep "am_anr" >"$V/A10-r$r-anr-events.txt"
say "am_anr 行数: $(wc -l <"$V/A10-r$r-anr-events.txt")"; cat "$V/A10-r$r-anr-events.txt" >>"$LOG"
D "adb shell logcat -b crash -d" >"$V/A10-r$r-crash.txt"
say "crash 缓冲区 $(wc -c <"$V/A10-r$r-crash.txt") 字节 -> A10-r$r-crash.txt"
echo "第 $r 轮完成"
