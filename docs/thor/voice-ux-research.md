# Thor 语音输入体验调研

调研时间：2026-11-14。范围是 Paseo 输入栏中的 Ling 语音转文字；输入法自身的语音入口不由 Paseo 控制。

## 可借鉴的交互

- Google 的 [Gboard Rambler 官方说明](https://support.google.com/gboard/answer/17468539?hl=en-ir)同时提供按住麦克风说话、松手结束，以及点按开始、点击完成结束两种操作。它在录音期间用动态光效表明状态；该产品的文字显示方式不应直接等同于实时逐字听写。
- [Apple 听写说明](https://support.apple.com/en-gb/guide/iphone/iph2c0651d2/ios)支持语音与键盘共用。用户已明确希望语音时不打开键盘，因此这里只借鉴保留草稿与可继续编辑的思路。
- [Android 无障碍建议](https://developer.android.com/guide/topics/ui/accessibility/views/apps-views)推荐交互控件的可聚焦或触摸区域至少 48 × 48 dp。实际图标可以更小，但扩大的触摸范围不应和旁边的停止或发送按钮重叠。

## Ling 能力边界

- Ling [多模态文档](https://developer.ant-ling.com/en/docs/tutorials/multimodal-understanding/)的 Ming-3.0-audio-flash 示例，先在 Chat Completions 请求中放入完整的 `audio_url` / Base64 音频，再请求生成结果。
- Ling [OpenAI 兼容接口说明](https://developer.ant-ling.com/en/docs/api-reference/chat/openai)中的 `stream: true` 是 **SSE 分块输出生成结果**。音频样本已随请求上传；这项参数本身不能证明支持持续发送麦克风数据，或识别过程中可修订的实时 partial。
- 本次项目内验证：使用授权 key 和 4.18 秒合成 WAV，完整音频请求得到 HTTP 200 `text/event-stream`，首个文本块约 3.30 秒，4 个文本块约 3.47 秒结束。这是一次本机请求观测，不包含手机采集和编码，不能作为普遍或端到端时延承诺。测试未在本笔记记录 key 或转写原文。
- 同一段合成 WAV 对官方 ASR 接口进行一次请求：HTTP 200，约 2.45 秒返回，结果与合成句子一致（忽略标点）。两次请求使用不同接口及响应模式，仅有各一次样本，不能据此确定速度或准确率排名；手机上的真实语音、网络、价格及调用限额仍须比较。
- 本次查阅上述官方云 API 文档，没有找到对 Ming 云服务持续音频上行或实时 ASR partial 的明确承诺；这不是对所有未查到的服务接口作否定。是否有专门的实时接口、权限、计费、语言和稳定 partial，需要向 Ling 确认或用官方 API 文档和真实请求验证。
- Ling 还提供专用 [音频转写接口](https://developer.ant-ling.com/en/docs/api-reference/audio/asr/)，当前文档仅列模型 `Ming-3.0-asr-tiny`：接收完整 WAV/MP3 文件，时长至多 30 秒、大小至多 10 MB，返回结构化 `text`，可传前文 `prompt` 辅助长语音衔接。文档明确此接口不支持 `stream`。该 key 已通过一次合成语音调用测试；真实速度、中文准确率和费用仍需实测，不能推定优于当前 Flash。
- [Cicada Android Segmenter](https://github.com/wquguru/cicada/blob/f119ba6/android/core/src/main/kotlin/cicada/Segmenter.kt)按停顿或长度切片；[ListenEngine](https://github.com/wquguru/cicada/blob/f119ba6/android/core/src/main/kotlin/cicada/ListenEngine.kt)将片段提交服务并按顺序显示。它是分段增量展示，不能据此宣称提供逐字实时识别。

## 当前实现和建议

- 当前 `LingSpeechRecognition.kt` 使用 `AudioRecord` 采集 16 kHz 单声道音频，交给 `LingSegmenter` 按 0.6 秒停顿或最长 2.5 秒截段；每段按顺序编码为 AAC（设备不支持时回退 WAV），请求 Ling 的 `Ming-3.0-audio-flash`，并把 SSE 内容转换成 `partial`，完成后发送 `result`。手柄与下屏麦克风继续共用同一套 JS 会话；结果进入当前输入框，不自动发送。
- 主触摸入口建议复用输入栏已有麦克风：按下立即显示「松手结束」和麦克风状态，松手立即停止采集，尾段识别完成前显示「识别中」，结果插入草稿，不自动发送。不要将录音按钮画成与旁边停止 Agent 完全相同的红色方块。是否上滑取消、短按无障碍模式或手柄键位应结合真机操作再定。
- 用户明确要求**识别文字进入当前输入框，语音输入时键盘不打开**。按下开始时若软键盘已打开则收起，结束后不自动重开，用户手动点输入框时再正常调出。收起前记住目标、草稿和光标，不依赖软键盘保持焦点；键盘隐藏造成布局变化时仍须继续追踪按住与松手。语音插入原光标位置，提前标识尚不稳定的片段，最终结果只修改自己负责的范围。普通消息、已有文字、问答答案是不同目标，必须明确每次要写到哪里，不隐式提交。
- 在当前 Ling Chat Completions 模式下，短片段和并行请求可以缩短首字出现时间，但会有延迟、分词截断、上下文和重复接缝、请求成本和并发压力，不能承诺逐字实时。真实流式输入接口如果可用，优先验证；否则先建立真实设备和网络下的延迟、准确率及成本基线，再比较分段频率和滚动窗口方案。
- 验证应覆盖：短语与连续长句、低音量、停顿、嘈杂、快速松手、网络抖动、权限拒绝、录音中断、快速再次按住、焦点和问答切换、键盘弹出及隐藏。分别测按下至录音启动、说话至首字、松手至麦克风停止和最终文字完成；松手停止采集不等于服务器结果已经返回。
