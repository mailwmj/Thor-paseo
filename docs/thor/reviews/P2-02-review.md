# P2-02 独立审查（未完成）

审查对象为 `origin/p2-02-dual-state`，行号均指该分支。未运行构建、应用或测试；未核验设备截图。以下是本轮已核实的发现，不能视为完整审查。

## 阻断

1. **密度变化可使重挂永远不发生（代码可确定）。** `PaseoDualDisplayModule.kt:282–286` 对仅密度变化执行 `scheduleSettleCheck(reason)` 后返回；`:305–311` 的延迟任务再次调用同一个 `sync`，没有记录已等待或应用稳定读数。若新密度持续与已挂载密度不同，每 600ms 再次调度，永远不会到达 `:289` 的 `mount`。下屏仍用旧密度，若此前隐藏则也无法恢复。建议延迟后直接对当前读数完成重挂，或明确区分首次变化与稳定复查，并验证持续变化及恢复。

## 重要

1. **旧 Activity 的 stop 可隐藏新 Activity 的下屏（代码可确定触发条件，实际时序需真机确认）。** `PaseoDualDisplayModule.kt:149–154` 只检查 `isMainActivity(activity)`，未检查它是否当前宿主；同类新 Activity 已启动并恢复后，旧实例的 stop 仍会设置 `foreground = false` 并 suspend 当前 `host`。建议按 Activity 身份处理 stop/start，覆盖两个同类实例交错的生命周期。
2. **快照与订阅之间有事件窗口（代码可确定，实际触发需确认）。** `dual-screen-connection.ts:25–26` 先获取和应用快照，`:33–52` 才分别订阅三个事件；其间原生变化的事件可能丢失，最后状态可停留在旧值。建议先订阅再获取快照，并确保同代事件和快照的先后顺序不会覆盖新值。

## 建议

1. **L7 祖先检查方向正确，根因尚未独立核验。** `BottomScreenHost.kt:287–291` 在坐标转换前检查 `isDescendantOf`，`:307–315` 沿真实 parent 链查找 decor，decor 自身跳过转换；这也适用于其他转发 child 的 ViewGroup。注释 `:277–282` 声称 Modal 转发是根因，但本轮未对照 RN 依赖源码和诊断记录，不能确认实机根因或十次点击结果。
2. **Provider 局部结构符合任务卡 E 的可见要求。** `bottom-screen-providers.tsx:42–67` 使用共享 queryClient、独立 portal host、每窗口 sheet provider 与裁决注释；文件内没有 KeyboardProvider、runtime bootstrap 或 layout 发布者。P2-03 共享实例注入是否完整保留尚未核验。

## 合并建议

**暂不建议合并。** 至少须修复密度复查无限重调度，并处理上述生命周期与快照竞态；随后完成独立复审。

本轮尚缺：L1–L6 完整调用链及按键 wrapper 审计；厂商设置读取、缺失回退与 observer 成对核验；快照的原生线程安全及代际乱序完整分析；开关关闭路径与 P2-03 合并注入；RN Modal 依赖源码和 L7 诊断；实现者 V1–V9 证据和真机表现。对这些项目结论为不确定，不能据此声称通过。
