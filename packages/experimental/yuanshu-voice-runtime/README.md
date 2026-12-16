# 语音运行服务

`@deepseek-ai/dsh-yuanshu-voice-runtime` 把元枢的麦克风采集和语音播报收敛成一个客户端服务。插件加载后服务注册为 `ctx.voice`，其他插件按接口取用，不再各自复制采集与播放代码。

## Summary

元枢语音运行服务的客户端包。它注册 `ctx.voice` 服务，向其他插件提供麦克风分段采集、播报期间静音、三档语音播报回退以及打断能力，不涉及识别、会话和界面。数字人语音插件是当前使用方，其他语音插件可按同一接口接入。

## 职责边界

- 负责：常开麦克风采集、按停顿切分单句并输出 16 kHz WAV、播报期间的静音与恢复、三档播报回退（桌面流式合成、桌面整段合成、系统语音）、打断与下一句预取。
- 不负责：语音识别、唤醒词判定、会话与提问、字幕、数字人形象和界面。这些由调用方按自己的业务规则决定，识别经 `remote.speech` 由调用方发起。
- 不新增宿主路由、不读写业务数据、不保存录音文件。

## 对外接口

服务由 `ctx.voice` 提供，类型从 `@deepseek-ai/dsh-yuanshu-voice-runtime/client` 取得。

| 成员 | 说明 |
| --- | --- |
| `listen(options)` | 开始一次持续采集，返回可 `start`、`setMuted`、`stop` 的句柄。`onSegment` 交出单句 WAV，`onSpeechChange` 报告开口与停顿，`onError` 报告麦克风失败。不传 `frameMs`、`vad` 时沿用 `@deepseek-ai/dsh-client-audio-runtime` 的默认断句。 |
| `speak(text, options)` | 播报一段文本。`options.voice` 指定音色，桌面桥使用 `id`，系统语音回退使用 `profile`；`volume` 回调驱动口型；`next` 供整段合成预取下一句。 |
| `cancelSpeech()` | 打断当前播报并丢弃预取音频。 |
| `speechAvailable` | 系统语音或桌面合成是否可用，调用方据此给出可理解的提示。 |

播报失败抛出 `SpeechFailure`，`kind` 为 `unavailable`（本机没有可用播报实现）或 `failed`（合成或播放失败），调用方负责翻译成员工可读的文案。插件卸载时服务释放仍在使用的麦克风。

## 接入方式

调用方在自己的 Cordis `inject` 中加入 `'voice'`，并用 `import type {} from '@deepseek-ai/dsh-yuanshu-voice-runtime/client'` 取得 `ctx.voice` 的类型声明；同时在 `package.json` 的 `dsh.client.inject` 中列出该包名。

```ts
export const inject = ['voice']

export function apply(ctx: Context): void {
  ctx.inject(['voice'], (scope) => {
    const listening = scope.voice.listen({ onSegment: (wav) => { void transcribe(wav) } })
    scope.effect(() => () => { void listening.stop() })
  })
}
```

## 当前使用方

`@deepseek-ai/dsh-yuanshu-avatar-voice` 通过本服务采集麦克风并按数字人音色播报，自己继续负责唤醒词、识别、会话与字幕。其他语音插件可按同一接口接入。

## 验收

1. 有可用系统中文语音时，`speak` 能朗读文本；接入桌面桥后优先使用桌面合成，音量回调随播放起伏。
2. 播报期间 `setMuted(true)` 后不再向调用方交付新的语音片段，`setMuted(false)` 后恢复。
3. 调用 `cancelSpeech` 后立即停止出声，未播完的预取不再播放。
4. 卸载插件或停止采集后，系统麦克风指示消失，没有遗留的音频环境。
