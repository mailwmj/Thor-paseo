#!/usr/bin/env bash
# 截两张屏（物理 display id），参数是输出前缀（不含扩展名，相对 thor-results/P1.5-verify/）。
# 上屏物理 id 4630946441858561667，下屏物理 id 4630946482288158084（见 thor-results/T0/SUMMARY.md）。
set -euo pipefail
prefix="$1"
root="$(cd "$(dirname "$0")/../../.." && pwd)"
bash "$root/thor-results/P1.5-verify/tools/d.sh" "adb shell screencap -p -d 4630946441858561667 /sdcard/_top.png" >/dev/null
bash "$root/thor-results/P1.5-verify/tools/d.sh" "adb shell screencap -p -d 4630946482288158084 /sdcard/_bot.png" >/dev/null
bash "$root/thor-results/P1.5-verify/tools/d.sh" "adb pull /sdcard/_top.png thor-results/P1.5-verify/${prefix}-top.png" >/dev/null
bash "$root/thor-results/P1.5-verify/tools/d.sh" "adb pull /sdcard/_bot.png thor-results/P1.5-verify/${prefix}-bottom.png" >/dev/null
echo "thor-results/P1.5-verify/${prefix}-top.png"
echo "thor-results/P1.5-verify/${prefix}-bottom.png"
