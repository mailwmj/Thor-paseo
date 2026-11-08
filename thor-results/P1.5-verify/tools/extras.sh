#!/usr/bin/env bash
# P1.5 补测 E1–E5。用法：bash tools/extras.sh <轮次 1..3>
set -uo pipefail
r="${1:?round number}"
root="$(cd "$(dirname "$0")/../../.." && pwd)"
cd "$root"
V=thor-results/P1.5-verify
LOG="$V/E-round$r.txt"
: > "$LOG"

say() { echo "$@" >>"$LOG"; }
D()   { bash "$V/tools/d.sh" "$@" 2>&1; }
run() { say "--- \$ adb $* (device $(D 'adb shell date +%H:%M:%S' | tr -d '\r'))"; D "adb $*" >>"$LOG"; }
shot() { D "bash $V/tools/shot.sh $1" >>"$LOG" 2>&1; }
ime_state() {
  D "adb shell dumpsys input_method" >"$1" 2>&1
  grep -E "mCurClient=|mCurTokenDisplayId|mShowRequested|mInputShown" "$1" | grep -vE "^ *$" >>"$LOG"
}
start_fresh() {
  run "shell am force-stop sh.paseo.debug"
  sleep 1
  run "shell am start -n sh.paseo.debug/.MainActivity"
  sleep 6
  say "pid: $(D 'adb shell pidof sh.paseo.debug' | tr -d '\r')"
}

say "############ P1.5 补测 第 $r 轮 ############"

say ""
say "#### E1 键盘已开时再点一次输入框（挪光标）"
start_fresh
run "shell input -d 4 tap 400 928"
sleep 3
run "shell input text hello"
sleep 1
shot "E1-r$r-typed"
run "shell input -d 4 tap 400 428"
sleep 3
ime_state "$V/E1-r$r-ime.txt"
shot "E1-r$r-retap"

say ""
say "#### E2 快速连点输入框 5 次（约 100ms 间隔，输入框初始未聚焦）"
start_fresh
D "adb logcat -c" >/dev/null 2>&1
run "shell input -d 4 tap 400 928;sleep 0.1;input -d 4 tap 400 928;sleep 0.1;input -d 4 tap 400 928;sleep 0.1;input -d 4 tap 400 928;sleep 0.1;input -d 4 tap 400 928"
sleep 3
ime_state "$V/E2-r$r-ime.txt"
D "adb logcat -d -v time -s PaseoDual:*" 2>&1 >"$V/E2-r$r-logcat.txt"
say "连点后 PaseoDual 日志（看有无 surface 重挂载 / ime 抖动）-> E2-r$r-logcat.txt"; cat "$V/E2-r$r-logcat.txt" >>"$LOG"
say "连点后 pid: $(D 'adb shell pidof sh.paseo.debug' | tr -d '\r')"
D "adb logcat -b events -d" 2>&1 | grep "am_anr" >"$V/E2-r$r-anr.txt"
say "am_anr 行数: $(wc -l <"$V/E2-r$r-anr.txt")"
shot "E2-r$r"

say ""
say "#### E3 点下屏输入框 → 点上屏空白 → 再点下屏输入框"
start_fresh
run "shell input -d 4 tap 400 928"
sleep 3
say "第 1 次点下屏输入框:"; ime_state "$V/E3-r$r-step1-ime.txt"; shot "E3-r$r-step1"
run "shell input -d 0 tap 150 400"
sleep 3
say "点上屏空白后:"; ime_state "$V/E3-r$r-step2-ime.txt"; shot "E3-r$r-step2"
run "shell input -d 4 tap 400 928"
sleep 3
say "第 2 次点下屏输入框:"; ime_state "$V/E3-r$r-step3-ime.txt"; shot "E3-r$r-step3"

say ""
say "#### E4 输入 hello 不发送，按 HOME 后再启动（只记录，不判对错）"
start_fresh
run "shell input -d 4 tap 400 928"
sleep 3
run "shell input text hello"
sleep 1
shot "E4-r$r-before-home"
run "shell input keyevent 3"
sleep 3
shot "E4-r$r-home"
run "shell am start -n sh.paseo.debug/.MainActivity"
sleep 6
say "重新启动后 pid: $(D 'adb shell pidof sh.paseo.debug' | tr -d '\r')"
ime_state "$V/E4-r$r-ime.txt"
shot "E4-r$r-relaunch"

say ""
say "#### E5 焦点变化后第一个 DOWN 是否丢失（每种 5 次）"
say "记录格式: <方向>-<第几次>: down=<0/1> up=<0/1> window=<top/bottom/none>"
for i in 1 2 3 4 5; do
  run "shell input -d 0 tap 150 400"
  sleep 1
  D "adb logcat -c" >/dev/null 2>&1
  run "shell input keyevent 96"
  sleep 1
  out=$(D "adb logcat -d -v time -s PaseoDual:*" | grep "key BUTTON_A")
  down=$(printf '%s' "$out" | grep -c "action=down" || true)
  up=$(printf '%s' "$out" | grep -c "action=up" || true)
  win=$(printf '%s' "$out" | grep -oE "window=[a-z]+" | head -1 | cut -d= -f2)
  say "top-$i: down=$down up=$up window=${win:-none}"
  {
    echo "===== top-$i 原始日志 ====="
    printf '%s\n' "$out"
  } >>"$V/E5-r$r-logcat.txt"

  run "shell input -d 4 tap 200 800"
  sleep 1
  D "adb logcat -c" >/dev/null 2>&1
  run "shell input keyevent 96"
  sleep 1
  out=$(D "adb logcat -d -v time -s PaseoDual:*" | grep "key BUTTON_A")
  down=$(printf '%s' "$out" | grep -c "action=down" || true)
  up=$(printf '%s' "$out" | grep -c "action=up" || true)
  win=$(printf '%s' "$out" | grep -oE "window=[a-z]+" | head -1 | cut -d= -f2)
  say "bottom-$i: down=$down up=$up window=${win:-none}"
  {
    echo "===== bottom-$i 原始日志 ====="
    printf '%s\n' "$out"
  } >>"$V/E5-r$r-logcat.txt"
done

say ""
say "#### 本轮末尾 ANR / 崩溃快照"
D "adb logcat -b events -d" 2>&1 | grep "am_anr" >"$V/E-round$r-anr.txt"
say "am_anr 行数: $(wc -l <"$V/E-round$r-anr.txt")"; cat "$V/E-round$r-anr.txt" >>"$LOG"
D "adb logcat -b crash -d" >"$V/E-round$r-crash.txt" 2>&1
say "crash 缓冲区 $(wc -c <"$V/E-round$r-crash.txt") 字节"
echo "补测轮次 $r 完成"
