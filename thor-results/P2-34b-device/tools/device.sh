#!/usr/bin/env bash
# P2-34b 真机验收的操作/取证脚本。工具链来自 mise（等价于 scripts/thor/env.ps1），
# 因为本机没有 PowerShell 7，全部走 bash。
#
#   snap <name>            上屏+下屏截图 + logcat 片段 + 当前焦点 -> raw/
#   key <name>             按键注入（input keyevent；十字键/摇杆见下）
#   stick <down|up|none>   右摇杆纵轴（sendevent ABS_RZ）
#   waitfor <描述> <秒> <cmd...>   轮询等待，成功返回 0，超时返回 1
set -uo pipefail

REPO=$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)
RAW=${RAW:-$REPO/thor-results/P2-34b-device/raw}
DISP_TOP=4630946441858561667
DISP_BOTTOM=4630946482288158084
CTRL=/dev/input/event9 # "Odin Controller"
ABS_RZ=5
ABS_HAT0Y=17
ABS_HAT0X=16

mkdir -p "$RAW"
# 工具链：只取需要的目录，转成 msys 路径（mise 的 PATH 是 Windows 写法，不能直接进 bash）。
if [ -f "$REPO/.thor-tmp/p2-34b-device/env.sh" ]; then
  . "$REPO/.thor-tmp/p2-34b-device/env.sh" >/dev/null
fi
export MSYS2_ARG_CONV_EXCL="*"

win() { cygpath -w "$1"; }

snap() {
  local name=$1
  # 屏幕一关，screencap 出来的就是雪花。先唤醒再抓。
  adb shell input keyevent KEYCODE_WAKEUP >/dev/null 2>&1
  adb shell screencap -p -d "$DISP_TOP" /data/local/tmp/p34b-top.png >/dev/null 2>&1
  adb shell screencap -p -d "$DISP_BOTTOM" /data/local/tmp/p34b-bottom.png >/dev/null 2>&1
  # adb 是 Windows 程序，本地目标路径要 Windows 写法
  adb pull /data/local/tmp/p34b-top.png "$(win "$RAW/$name-top.png")" >/dev/null 2>&1
  adb pull /data/local/tmp/p34b-bottom.png "$(win "$RAW/$name-bottom.png")" >/dev/null 2>&1
  adb shell "logcat -d -v time -s PaseoDual:* ThorDual:* ReactNativeJS:* AndroidRuntime:E" \
    > "$RAW/$name-logcat.txt" 2>&1
  adb shell "dumpsys window | grep -E 'mCurrentFocus'" > "$RAW/$name-focus.txt" 2>&1
  printf '%s\n' "$name"
}

stick_raw() {
  adb shell "sendevent $CTRL 3 $ABS_RZ $1; sendevent $CTRL 0 0 0" >/dev/null 2>&1
}

stick() {
  case $1 in
    down) stick_raw 32000 ;;
    up) stick_raw -32000 ;;
    none) stick_raw 0 ;;
    *) echo "stick down|up|none" >&2; return 2 ;;
  esac
}

hat() {
  adb shell "sendevent $CTRL 3 $1 $2; sendevent $CTRL 0 0 0" >/dev/null 2>&1
}

# 按键一律用 input keyevent KEYCODE_BUTTON_*，app 侧按 KeyEvent.keyCodeToString 的
# "BUTTON_L1" 之类名字查表（packages/app/src/dual-screen/keys/key-table.ts）。
key() {
  case $1 in
    a) adb shell input keyevent KEYCODE_BUTTON_A ;;
    b) adb shell input keyevent KEYCODE_BUTTON_B ;;
    x) adb shell input keyevent KEYCODE_BUTTON_X ;;
    y) adb shell input keyevent KEYCODE_BUTTON_Y ;;
    l1) adb shell input keyevent KEYCODE_BUTTON_L1 ;;
    r1) adb shell input keyevent KEYCODE_BUTTON_R1 ;;
    l2) adb shell input keyevent KEYCODE_BUTTON_L2 ;;
    r2) adb shell input keyevent KEYCODE_BUTTON_R2 ;;
    r3) adb shell input keyevent KEYCODE_BUTTON_THUMBR ;;
    select) adb shell input keyevent KEYCODE_BUTTON_SELECT ;;
    up) hat $ABS_HAT0Y -1; sleep 0.05; hat $ABS_HAT0Y 0 ;;
    down) hat $ABS_HAT0Y 1; sleep 0.05; hat $ABS_HAT0Y 0 ;;
    left) hat $ABS_HAT0X -1; sleep 0.05; hat $ABS_HAT0X 0 ;;
    right) hat $ABS_HAT0X 1; sleep 0.05; hat $ABS_HAT0X 0 ;;
    *) echo "key a|b|x|y|l1|r1|l2|r2|r3|select|up|down|left|right" >&2; return 2 ;;
  esac
}

tap() {
  adb shell input tap "$1" "$2"
}

waitfor() {
  local what=$1 timeout=$2
  shift 2
  local waited=0
  while :; do
    if "$@" >/dev/null 2>&1; then
      echo "[wait] $what: ok after ${waited}s"
      return 0
    fi
    if [ "$waited" -ge "$timeout" ]; then
      echo "[wait] $what: TIMEOUT after ${timeout}s" >&2
      return 1
    fi
    sleep 1
    waited=$((waited + 1))
  done
}

case ${1:-} in
  snap) snap "$2" ;;
  key) key "$2" ;;
  stick) stick "$2" ;;
  tap) tap "$2" "$3" ;;
  *) echo "用法: device.sh {snap <name>|key <name>|stick down|up|none|tap x y}" >&2; exit 2 ;;
esac
