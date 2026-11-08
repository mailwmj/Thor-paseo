#!/usr/bin/env bash
# 对照/诊断构建（attempts/control-build.patch）用的脚本：P1 对照实验 + P2/P3 根因取证。
# 用法：bash thor-results/P1.6-F1/tools/diag.sh a2 5    （P1 对照实验：A2 共 5 轮）
#       bash thor-results/P1.6-F1/tools/diag.sh p2 3    （P2：发送后首键）
#       bash thor-results/P1.6-F1/tools/diag.sh p3 3    （P3：HOME 再回来）
set -uo pipefail
mode="${1:?mode}"
rounds="${2:?rounds}"
root="$(cd "$(dirname "$0")/../../.." && pwd)"
cd "$root"
V=thor-results/P1.6-F1/attempts
T=thor-results/P1.6-F1/tools
mkdir -p "$V"

D() { bash "$T/d.sh" "$@" 2>&1 | tr -d '\r'; }
shot() { bash "$T/shot.sh" "$1" >/dev/null 2>&1; }
pres_block() { awk '/Window #[0-9]+ Window\{(.*) u0 sh\.paseo\.debug\}:/{inblock=1} inblock{print} inblock&&/keepClearAreas:/{exit}'; }
focus_snapshot() {
  D "adb shell dumpsys window" | grep -E "mCurrentFocus|mFocusedApp" | head -6
  D "adb shell dumpsys window" | grep -oE "mTopFocusedDisplayId=[0-9]+"
  D "adb shell dumpsys input" | grep -E "^FocusedWindow|FocusedDisplayId|FocusedWindows|^  [0-9]+: name=" | head -8
}

case "$mode" in
a2)
  LOG="$V/control-a2.txt"; : > "$LOG"
  for r in $(seq 1 "$rounds"); do
    echo "===== 对照实验 A2 第 $r 轮 =====" >>"$LOG"
    D "adb shell am force-stop sh.paseo.debug" >/dev/null
    sleep 1
    D "adb shell am start -n sh.paseo.debug/.MainActivity" >/dev/null
    sleep 7
    D "adb shell input -d 4 tap 400 928" >/dev/null
    sleep 3
    D "adb shell dumpsys input_method" >"$V/control-a2-r$r-ime.txt"
    echo "mShowRequested/mInputShown/mCurClient/mCurTokenDisplayId:" >>"$LOG"
    grep -oE "mShowRequested=(true|false)|mInputShown=(true|false)|mCurTokenDisplayId=[0-9]+|displayId=[0-9]+" \
      "$V/control-a2-r$r-ime.txt" | head -6 >>"$LOG"
    D "adb shell dumpsys window windows" | awk '/Window #[0-9]+ Window\{(.*) u0 InputMethod\}:/{inblock=1;print ""} inblock{print} inblock&&/keepClearAreas:/{inblock=0}' \
      >"$V/control-a2-r$r-ime-window.txt"
    grep -E "mDisplayId=|touchable region=" "$V/control-a2-r$r-ime-window.txt" >>"$LOG"
    shot "attempts/control-a2-r$r"
    echo "截图 -> attempts/control-a2-r$r-{top,bottom}.png" >>"$LOG"
  done
  ;;
p2)
  LOG="$V/p2-before-send.txt"; : > "$LOG"
  for r in $(seq 1 "$rounds"); do
    echo "===== P2 第 $r 轮（旧发送流程：reset 后 blur）=====" >>"$LOG"
    D "adb shell am force-stop sh.paseo.debug" >/dev/null
    sleep 1
    D "adb shell am start -n sh.paseo.debug/.MainActivity" >/dev/null
    sleep 7
    D "adb shell input -d 4 tap 400 928" >/dev/null
    sleep 3
    echo "--- 输入 hello（键盘已开，发送按钮上移到 1088,440）" >>"$LOG"
    D "adb shell input text hello" >/dev/null
    sleep 2
    echo "--- 发送前的焦点状态" >>"$LOG"
    focus_snapshot >>"$LOG"
    D "adb shell dumpsys window windows" | pres_block >"$V/p2-r$r-send-pres-window.txt"
    D "adb shell logcat -c" >/dev/null
    D "adb shell input -d 4 tap 1088 440" >/dev/null
    sleep 3
    echo "--- 发送后的焦点状态" >>"$LOG"
    focus_snapshot >>"$LOG"
    D "adb shell dumpsys window windows" | pres_block >"$V/p2-r$r-after-pres-window.txt"
    D "adb shell dumpsys input_method" | grep -E "mCurClient|mServedView|mShowRequested|mInputShown|mCurTokenDisplayId" >"$V/p2-r$r-after-ime.txt"
    echo "--- 发送后 IME" >>"$LOG"; cat "$V/p2-r$r-after-ime.txt" >>"$LOG"
    echo "--- 发送后不触摸，注入 DPAD_DOWN(20)" >>"$LOG"
    D "adb shell input keyevent 20" >/dev/null
    sleep 1
    echo "--- 再注入 BUTTON_A(96)" >>"$LOG"
    D "adb shell input keyevent 96" >/dev/null
    sleep 2
    D "adb shell logcat -d -v time -s PaseoDual:*" | grep -E "raw |key |ime " >"$V/p2-r$r-logcat.txt"
    cat "$V/p2-r$r-logcat.txt" >>"$LOG"
    shot "attempts/p2-r$r"
    echo "pid: $(D 'adb shell pidof sh.paseo.debug')" >>"$LOG"
  done
  ;;
p3)
  LOG="$V/p3-before-home.txt"; : > "$LOG"
  for r in $(seq 1 "$rounds"); do
    echo "===== P3 第 $r 轮（旧生命周期：paused 不回收 surface）=====" >>"$LOG"
    D "adb shell am force-stop sh.paseo.debug" >/dev/null
    sleep 1
    D "adb shell am start -n sh.paseo.debug/.MainActivity" >/dev/null
    sleep 7
    D "adb shell input -d 4 tap 400 928" >/dev/null
    sleep 3
    D "adb shell input text hello" >/dev/null
    sleep 2
    shot "attempts/p3-r$r-typed"
    echo "--- HOME 前下屏 surface 状态（PaseoDual 日志）" >>"$LOG"
    D "adb shell logcat -c" >/dev/null
    D "adb shell input keyevent 3" >/dev/null
    sleep 4
    echo "--- HOME 后" >>"$LOG"
    D "adb shell logcat -d -v time -s PaseoDual:*" | grep -E "surface|activity|ime " >"$V/p3-r$r-home-logcat.txt"
    cat "$V/p3-r$r-home-logcat.txt" >>"$LOG"
    D "adb shell dumpsys window windows" | pres_block >"$V/p3-r$r-home-pres-window.txt"
    echo "HOME 后下屏 PRESENTATION 窗口数: $(cat "$V/p3-r$r-home-pres-window.txt" | grep -c 'ty=PRESENTATION')" >>"$LOG"
    D "adb shell dumpsys input_method" | grep -E "mCurClient|mServedView|mShowRequested|mInputShown" >"$V/p3-r$r-home-ime.txt"
    cat "$V/p3-r$r-home-ime.txt" >>"$LOG"
    shot "attempts/p3-r$r-home"
    echo "--- 重新启动（回到前台）" >>"$LOG"
    D "adb shell am start -n sh.paseo.debug/.MainActivity" >/dev/null
    sleep 5
    D "adb shell logcat -d -v time -s PaseoDual:*" | grep -E "surface|activity|ime " >"$V/p3-r$r-return-logcat.txt"
    cat "$V/p3-r$r-return-logcat.txt" >>"$LOG"
    D "adb shell dumpsys input_method" | grep -E "mCurClient|mServedView|mShowRequested|mInputShown" >"$V/p3-r$r-return-ime.txt"
    cat "$V/p3-r$r-return-ime.txt" >>"$LOG"
    D "adb shell dumpsys window windows" | pres_block >"$V/p3-r$r-return-pres-window.txt"
    echo "回来后的下屏 PRESENTATION 窗口数: $(cat "$V/p3-r$r-return-pres-window.txt" | grep -c 'ty=PRESENTATION')" >>"$LOG"
    shot "attempts/p3-r$r-return"
    echo "pid: $(D 'adb shell pidof sh.paseo.debug')" >>"$LOG"
  done
  ;;
*) echo "unknown mode $mode"; exit 2 ;;
esac
echo "done: $LOG"
