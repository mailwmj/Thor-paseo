#!/usr/bin/env bash
# P2-34a 真机验收的操作/取证脚本（bash 版，绕开本机缺 PowerShell 7 的问题）。
# 工具链来自 mise（与 scripts/thor/env.ps1 同一套 Java/SDK/adb）。
#
#   snap <name>            上屏+下屏截图 + 本次操作的 PaseoDual logcat 片段 -> raw/
#   stick <down|up|none>   右摇杆（真事件注入，sendevent 到 Odin Controller）
#   key <name>             按键注入（input keyevent / HAT 轴）
#   waitfor <描述> <秒> <cmd...>   轮询等待，成功即返回，超时返回 1
set -uo pipefail

REPO=/e/project/Thor-paseo
RAW=$REPO/thor-results/P2-34a-device/raw
DISP_TOP=4630946441858561667
DISP_BOTTOM=4630946482288158084
PKG=sh.paseo.debug
CTRL=/dev/input/event9 # "Odin Controller"（键+A-HAT 轴都在这里）
# 右摇杆纵轴 = ABS_RZ(0x05)；代码优先读 AXIS_RZ，0x02 只在没有 RZ 时兜底
ABS_RZ=5
ABS_HAT0Y=17

mkdir -p "$RAW"
export MSYS2_ARG_CONV_EXCL="*"
. "$REPO/.thor-tmp/p2-34a-device/env.sh" >/dev/null

adbd() { adb "$@"; }

snap() {
  local name=$1
  adbd shell screencap -p -d "$DISP_TOP" "/data/local/tmp/p2-34a-top.png" >/dev/null 2>&1
  adbd shell screencap -p -d "$DISP_BOTTOM" "/data/local/tmp/p2-34a-bottom.png" >/dev/null 2>&1
  # adb 是 Windows 程序，本地目标路径要 Windows 写法
  adbd pull "/data/local/tmp/p2-34a-top.png" "$(cygpath -w "$RAW/$name-top.png")" >/dev/null 2>&1
  adbd pull "/data/local/tmp/p2-34a-bottom.png" "$(cygpath -w "$RAW/$name-bottom.png")" >/dev/null 2>&1
  adbd shell "logcat -d -v time -s PaseoDual:* ThorDual:* ReactNativeJS:*" > "$RAW/$name-logcat.txt" 2>&1
  adbd shell "dumpsys window | grep -E 'mCurrentFocus'" > "$RAW/$name-focus.txt" 2>&1
  printf '%s' "$name"
}

# 右摇杆纵向。val 用满量程，能触发连发；0 是回中。
stick_raw() {
  local val=$1
  adbd shell "sendevent $CTRL 3 $ABS_RZ $val; sendevent $CTRL 0 0 0" >/dev/null 2>&1
}

stick() {
  case $1 in
    down) stick_raw 32000 ;;
    up) stick_raw -32000 ;;
    none) stick_raw 0 ;;
    *) echo "stick down|up|none" >&2; return 2 ;;
  esac
}

# HAT 轴按键（Odin 的十字键是 ABS_HAT0X/0Y，值域 -1..1）
hat() {
  local code=$1 val=$2
  adbd shell "sendevent $CTRL 3 $code $val; sendevent $CTRL 0 0 0" >/dev/null 2>&1
}

key() {
  case $1 in
    a) adbd shell input keyevent KEYCODE_BUTTON_A ;;
    b) adbd shell input keyevent KEYCODE_BUTTON_B ;;
    x) adbd shell input keyevent KEYCODE_BUTTON_X ;;
    y) adbd shell input keyevent KEYCODE_BUTTON_Y ;;
    l1) adbd shell input keyevent KEYCODE_BUTTON_L1 ;;
    r1) adbd shell input keyevent KEYCODE_BUTTON_R1 ;;
    select) adbd shell input keyevent KEYCODE_BUTTON_SELECT ;;
    up) hat $ABS_HAT0Y -1; adbd shell "sleep 0.05"; hat $ABS_HAT0Y 0 ;;
    down) hat $ABS_HAT0Y 1; adbd shell "sleep 0.05"; hat $ABS_HAT0Y 0 ;;
    left) hat 16 -1; adbd shell "sleep 0.05"; hat 16 0 ;;
    right) hat 16 1; adbd shell "sleep 0.05"; hat 16 0 ;;
    *) echo "key a|b|x|y|l1|r1|select|up|down|left|right" >&2; return 2 ;;
  esac
}

# 轮询等待：waitfor <描述> <超时秒> <判断命令...>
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
  snap) snap "$2" >/dev/null; echo "$RAW/$2-*.png" ;;
  stick) stick "$2" ;;
  key) key "$2" ;;
  waits) ;;
  *) echo "用法: device.sh {snap <name>|stick down|up|none|key <name>}" >&2; exit 2 ;;
esac
