---
description: "供 Client 功能共用的浏览器音频采集、语音播报、语音活动检测与 WAV 编码能力。"
kind: package-library
---
# @deepseek-ai/dsh-client-audio-runtime

[English](README.md) | 中文

## 概述

Client 功能可以通过此浏览器安全的基础库采集麦克风音频、检测语音停顿、播放系统语音并编码 WAV 数据。对话与数字人语音功能共用这些基础能力，同时各自管理请求和取消行为。

## 目录

- [使用本包](#use-this-package)
- [了解实现](#understand-the-implementation)
- [延伸阅读](#further-exploration)
- [模型体验](#model-experience)
- [已知限制与暂缓事项](#known-limitations-and-deferred-work)
- [开发备注](#dev-note)

-----

## 使用本包

<a id="use-this-package"></a>

从包入口导入浏览器音频基础能力。本包不会挂载到 profile。

```ts client
import { ContinuousCapture, audioBase64 } from '@deepseek-ai/dsh-client-audio-runtime'
```

## 了解实现

<a id="understand-the-implementation"></a>

<details>
<summary>实现细节——点击展开</summary>

麦克风采集负责访问媒体设备并解码音频。VAD 类根据采样音量判断语音活动，WAV 帮助函数编码单声道 PCM 数据。浏览器语音播报使用当前环境提供的音色。功能插件决定何时采集、识别或播报。

</details>

## 延伸阅读

<a id="further-exploration"></a>

- [连续语音对话](../../experimental/client-ui-voice-conversation/README.zh.md)

## 模型体验

<a id="model-experience"></a>

无，因为本库提供浏览器音频基础能力，不注册面向模型的内容。

#### KV Cache 影响

无；本库不组装或发送模型请求。

## 已知限制与暂缓事项

<a id="known-limitations-and-deferred-work"></a>

- 麦克风采集需要浏览器媒体 API 和用户授权。
- 系统语音音色取决于浏览器或操作系统提供的音色。

### 开发备注

<a id="dev-note"></a>

<details>
<summary>维护者工作上下文——点击展开</summary>

无。

</details>
