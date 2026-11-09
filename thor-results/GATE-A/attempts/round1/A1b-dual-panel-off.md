# A1 的另一种思路：关掉下屏再冷启动

目的：判断崩溃是"下屏 surface 挂上时才发生"还是"上屏 root 自己就崩"。

步骤：

```bash
adb install -r artifacts/GATE-A-dual-8950c34d8.apk
settings get system dual_screen_display_mode   # 0
settings put system dual_screen_display_mode 1 # 关下屏
adb shell am start -n sh.paseo.debug/.MainActivity
settings put system dual_screen_display_mode 0 # 复原
```

结果：仍然崩，且 `/proc` 进程随后停在 RootErrorBoundary 的错误页。
日志 `attempts/A1b-dual-panel-off-0919-logcat.txt`：

```text
09:19:32.576 ReactNativeJS: Running "main"
09:19:32.583 PaseoDual: state reason=enabled mounted=false visible=false displayOn=false foreground=true ...
09:19:32.964 ReactNativeJS: { [TypeError: Cannot read property 'surfaceVisible' of undefined]
```

结论：崩溃与下屏 surface 无关，上屏 `useIsThorDualActive()` 一进来就抛异常。
因此"单屏回退（A9）"在双屏包里也无法进入。
