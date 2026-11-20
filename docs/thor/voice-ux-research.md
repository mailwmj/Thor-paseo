# Ling 接口能力边界

调研时间：2026-11-14。现行语音实现见 [SPEC.md](SPEC.md) §6；交互借鉴（Gboard、Apple 听写、Android 48dp 触控）和已落地的建议在 git 历史里。

- 当前用的是 Chat Completions 里的 `Ming-3.0-audio-flash`（[多模态文档](https://developer.ant-ling.com/en/docs/tutorials/multimodal-understanding/)）：请求里放完整的 `audio_url` / Base64 音频，再生成结果。
- `stream: true` 只是 **SSE 分块输出生成结果**（[OpenAI 兼容接口](https://developer.ant-ling.com/en/docs/api-reference/chat/openai)），不代表支持持续上传麦克风数据或可修订的实时 partial。所以 App 采用"按停顿切段、逐段请求、按序显示"的增量方式（同 [Cicada Segmenter](https://github.com/wquguru/cicada/blob/f119ba6/android/core/src/main/kotlin/cicada/Segmenter.kt)），不能宣称逐字实时识别。
- 官方文档里没有找到 Ming 云服务持续音频上行或实时 ASR partial 的承诺；要用需向 Ling 确认或实测。
- 专用 [音频转写接口](https://developer.ant-ling.com/en/docs/api-reference/audio/asr/)：模型 `Ming-3.0-asr-tiny`，完整 WAV/MP3，≤ 30 秒、≤ 10 MB，返回 `text`，可传前文 `prompt`，不支持 `stream`。
- 单次本机观测（4.18 秒合成 WAV，不含手机采集和编码，不能当普遍时延）：Flash 首个文本块约 3.30 秒、结束约 3.47 秒；ASR 接口约 2.45 秒返回且结果正确。各一次样本，不足以排名速度或准确率；真实语音、网络、价格和限额仍须比较。
- 短片段和并行请求能缩短首字时间，代价是分词截断、接缝重复、请求成本和并发压力。
