#!/usr/bin/env bash
# 把截图里"主机别名/用户名"那一段涂黑（保留行标题和后半段副标题，证据仍然可读）。
# 用法: redact.sh <in.png> <out.png> <x> <w> <y1> [y2 y3 ...]
#   x/w   涂黑框的横向范围
#   yN    要涂黑的副标题文字中心 y
set -eu
in=$1; out=$2; x=$3; w=$4
shift 4
filters=""
for y in "$@"; do
  top=$((y - 28))
  [ "$top" -lt 0 ] && top=0
  filters="${filters}drawbox=x=${x}:y=${top}:w=${w}:h=52:color=0x101014@1:t=fill,"
done
filters="${filters%,}"
ffmpeg -y -loglevel error -i "$in" -vf "$filters" "$out"
