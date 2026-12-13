import type { AssistantService } from '@deepseek-ai/dsh-yuanshu-platform-core/client'

/** 数字人语音端口，仅描述单次监听所需能力，不依赖浏览器和界面。 */
export interface VoicePorts {
  readonly autoWake?: { read(): boolean; save(enabled: boolean): void }
  readonly endConversation?: () => void
  readonly wakePhrase?: Pick<AssistantService['wakePhrase'], 'getSnapshot' | 'subscribe'>
  /** 唤醒模式使用单独的本机识别端口，不走默认识别器。 */
  readonly prepareWake?: (signal: AbortSignal) => Promise<(wav: Uint8Array, signal: AbortSignal) => Promise<string>>
  readonly guard: () => () => boolean
  readonly prepare: (signal: AbortSignal) => Promise<void>
  readonly capture: (segment: (wav: Uint8Array) => void, onset: () => void, lost: () => void, wake: boolean) => {
    setMuted(muted: boolean): void
    start(): Promise<void>
    stop(): Promise<void>
  }
  readonly transcribe: (wav: Uint8Array, signal: AbortSignal) => Promise<string>
  readonly ask: (text: string, signal: AbortSignal, preview: (partial: string) => void) => Promise<string>
  readonly speaker: {
    speak(text: string, volume?: (rms: number) => void, next?: string): Promise<void>
    cancel(): void
  }
}
