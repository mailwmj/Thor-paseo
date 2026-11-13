#!/usr/bin/env bash
# 验收用 adb 包装：把命令交给 artifacts/dev.ps1 执行。
# 用法：bash thor-results/P1.5-verify/tools/d.sh "adb shell getprop ro.product.model"
set -euo pipefail
cd "$(dirname "$0")/../../.."
exec powershell.exe -NoProfile -ExecutionPolicy Bypass -File artifacts/dev.ps1 "$*"
