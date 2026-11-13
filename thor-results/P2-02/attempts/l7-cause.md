# L7：`parameter must be a descendant of this view` 的真实原因

诊断构建：提交 `be63f1457` + 未提交的诊断改动（`BottomScreenHost.findFieldAt` 里在坐标转换外层捕获
`IllegalArgumentException`，打印视图链后原样抛出；下屏控制台外壳挂一个 4 秒后自动打开的
`Modal`）。APK：`build-fast.ps1` 产出 `paseo-dogfood-arm64.apk`，sha256
`ebb869ef091dfd2b1d3ef4f3a6d2224235c64ab429f864cf4658a8e4bb0721d4`，构建时工作区为
`be63f1457-dirty`。

复现：冷启动（`am start -n sh.paseo.debug/.MainActivity`）→ 自动打开 RN `Modal` →
`adb shell input -d 4 tap 700 500` 点下屏一次，进程立即崩溃。日志见
[`l7-diagnosis-crash.txt`](l7-diagnosis-crash.txt)。之后同一操作可稳定复现。

失败点不在"树在变动"，而是**命中测试走进了另一个窗口的视图树**：

```
hit-test broken view=[com.facebook.react.views.view.ReactViewGroup
  <- com.facebook.react.views.modal.ReactModalHostView$DialogRootViewGroup
  <- android.widget.FrameLayout <- android.widget.FrameLayout
  <- android.widget.LinearLayout <- com.android.internal.policy.DecorView
  <- android.view.ViewRootImpl]
  depth=6 attached=true sameRoot=false sameToken=false
```

- 链上的 `DecorView` 是 **Modal 对话框自己的** decor，不是下屏 Presentation 的 decor
  （`decor=com.android.internal.policy.DecorView`，`sameRoot=false`，`windowToken` 也不同）。
- 从下屏 decor 出发只用 `getChildAt` 递归，却能拿到这棵树里的节点：因为
  `ReactModalHostView` 是下屏 React 树里的一个 `ViewGroup`，它把子节点查询**转发**给另一窗口里的
  `DialogRootViewGroup`：

  `node_modules/react-native/ReactAndroid/src/main/java/com/facebook/react/views/modal/ReactModalHostView.kt`
  - `:72` `public class ReactModalHostView(context: ThemedReactContext) : ViewGroup(`
  - `:158-160` `addView` 转发到 `dialogRootViewGroup.addView`
  - `:163` `override fun getChildCount(): Int = dialogRootViewGroup.childCount`
  - `:165` `override fun getChildAt(index: Int): View? = dialogRootViewGroup.getChildAt(index)`
  - `:360` `addView(dialogRootViewGroup)`

所以 `getChildAt` 返回的节点**不保证**是当前 decor 的后代，`ViewGroup.offsetDescendantRectToMyCoords`
于是抛异常。这与 Terra 审查"重要 2"里列出的第二种可能（"某自定义 ViewGroup 暴露的 child 与 parent
链不一致"）一致，**不是**瞬态 detach，也不是 `view.rootView === decorView.rootView` 能挡住的情况
（同根兄弟同样不是后代）。

## 修法（按卡片）

坐标转换前验证 parent 链确实到达目标 decor；decor 自身单独处理（它的 bounds 已经是自己的坐标系），
失效节点跳过。这样既挡住 `ReactModalHostView` 这种代理 ViewGroup，也挡住任何瞬态 detach 的节点。
