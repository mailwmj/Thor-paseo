#!/usr/bin/env bash
# F1-2：A2 对照实验数据采集（点下屏输入框 → 键盘是否弹出）。用法：bash tools/f12.sh <标签> <轮数> <输出目录>
set -uo pipefail
label="${1:?label}"
rounds="${2:?rounds}"
outdir="${3:-thor-results/P1.6-F1}"
root="$(cd "$(dirname "$0")/../../.." && pwd)"
cd "$root"
T=thor-results/P1.6-F1/tools
mkdir -p "$outdir"
LOG="$outdir/${label}.txt"
: > "$LOG"

D() { bash "$T/d.sh" "$@" 2>&1 | tr -d '\r'; }
for r in $(seq 1 "$rounds"); do
  echo "===== $label 第 $r 轮 =====" >>"$LOG"
  D "adb shell am force-stop sh.paseo.debug" >/dev/null
  sleep 1
  D "adb shell am start -n sh.paseo.debug/.MainActivity" >/dev/null
  sleep 7
  D "adb shell logcat -c" >/dev/null
  D "adb shell input -d 4 tap 400 928" >/dev/null
  sleep 3
  D "adb shell dumpsys input_method" >"$outdir/${label}-r$r-ime.txt"
  echo "--- IME 关键字段" >>"$LOG"
  grep -oE "mShowRequested=(true|false)|mInputShown=(true|false)|mCurTokenDisplayId=[0-9]+" \
    "$outdir/${label}-r$r-ime.txt" | head -4 >>"$LOG"
  echo "--- 本轮 PaseoDual 日志" >>"$LOG"
  D "adb shell logcat -d -v time -s PaseoDual:*" | grep -E "ime |surface " >"$outdir/${label}-r$r-logcat.txt"
  cat "$outdir/${label}-r$r-logcat.txt" >>"$LOG"
  bash "$T/shot.sh" "${label}-r$r" >/dev/null 2>&1 || true
  echo "截图 -> $outdir/${label}-r$r-{top,bottom}.png" >>"$LOG"
done
grep -c "mShowRequested=true" "$LOG" >/dev/null
echo "弹出轮数: $(grep -c 'mShowRequested=true' "$LOG") / $rounds"
echo "日志: $LOG"
