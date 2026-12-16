/** `ctx.voice`：元枢各插件共用的麦克风采集与播报端口，不涉及识别、会话和界面。 */
import { ContinuousCapture } from '@deepseek-ai/dsh-client-audio-runtime'
import type { CaptureFailure, VadOptions } from '@deepseek-ai/dsh-client-audio-runtime'
import { Service } from '@deepseek-ai/cordis'
import type { Context } from '@deepseek-ai/cordis'
import { createSpeaker } from './speaker.ts'
import type { SpeakOptions } from './speaker.ts'

declare module '@deepseek-ai/cordis' {
  interface Context {
    voice: VoiceRuntime
  }
}

/** 采集参数；未给出的字段沿用 audio-runtime 的默认断句。 */
export interface VoiceListenOptions {
  /** 一句话结束，交出可提交识别的 WAV 字节。 */
  readonly onSegment: (wav: Uint8Array) => void
  /** 用户开口或停顿，用于打断播报或切换状态。 */
  readonly onSpeechChange?: (speaking: boolean) => void
  /** 麦克风不可用或中途断开。 */
  readonly onError?: (failure: CaptureFailure) => void
  /** 音量采样间隔，单位毫秒。 */
  readonly frameMs?: number
  /** 断句灵敏度；待机唤醒可以调得更灵敏。 */
  readonly vad?: VadOptions
}

/** 一次采集的句柄；静音用于播报期间防止外放回声。 */
export interface VoiceListening {
  /** 申请麦克风并开始持续监听。 */
  start(): Promise<void>
  /** 开关麦克风音轨并作废在录片段。 */
  setMuted(muted: boolean): void
  /** 停止监听并释放麦克风；未结束的句子直接丢弃。 */
  stop(): Promise<void>
}

/** 由插件注册的 `voice` 服务；当前环境没有播报实现时 `speechAvailable` 为 false。 */
export class VoiceRuntime extends Service {
  private readonly speaker = createSpeaker()
  private readonly captures = new Set<VoiceListening>()

  /**
   * @param ctx - 注册该服务的插件上下文。
   */
  constructor(ctx: Context) {
    super(ctx, 'voice')
    ctx.effect(() => () => {
      for (const listening of this.captures) void listening.stop()
    }, 'yuanshu-voice-runtime: release microphones')
  }

  /** 系统语音或桌面合成是否可用。 */
  get speechAvailable(): boolean {
    return this.speaker.available
  }

  /**
   * 开始一次持续采集。
   * @param options - 分段回调与断句参数。
   * @returns 可静音、可释放的采集句柄。
   */
  listen(options: VoiceListenOptions): VoiceListening {
    const capture = new ContinuousCapture({
      onSegment: options.onSegment,
      ...(options.onSpeechChange ? { onSpeechChange: options.onSpeechChange } : {}),
      ...(options.onError ? { onError: options.onError } : {}),
    }, {
      ...(options.frameMs === undefined ? {} : { frameMs: options.frameMs }),
      ...(options.vad === undefined ? {} : { vad: options.vad }),
    })
    const listening: VoiceListening = {
      start: () => capture.start(),
      setMuted: (muted) => { capture.setMuted(muted) },
      stop: async () => {
        this.captures.delete(listening)
        await capture.stop()
      },
    }
    this.captures.add(listening)
    return listening
  }

  /**
   * 播报一段文本。
   * @param text - 待播报文本。
   * @param options - 音色、音量回调和下一句预取文本。
   * @returns 播报或被打断后完成；不可用时抛出 SpeechFailure。
   */
  speak(text: string, options: SpeakOptions): Promise<void> {
    return this.speaker.speak(text, options)
  }

  /** 打断当前播报并丢弃预取音频。 */
  cancelSpeech(): void {
    this.speaker.cancel()
  }
}
