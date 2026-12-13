/** JSON-safe inputs and results of the experimental speech Remote namespace. */
import type { SpeechFailureCode, SpeechProviderId, SpeechSnapshot } from '@deepseek-ai/dsh-experimental-speech-to-text/types'
import type {} from '@deepseek-ai/dsh-typert-protocol'

declare module '@deepseek-ai/dsh-typert-protocol' {
  interface RemoteErrorDetailsMap {
    /** Audio encoding or intake limits prevented transcription. */
    'speech/invalid-audio': { readonly reason: string }
    /** The selected provider rejected transcription; `code` is present when the provider classified the failure. */
    'speech/transcription-failed': { readonly reason: string; readonly code?: SpeechFailureCode }
  }
}

/** Complete recording submitted for transcription, separate from Session admission. */
export interface TranscriptionRequest {
  /** 唤醒监听限定为已选定的宿主本地识别器，禁止云端回退。 */
  readonly localOnly?: boolean
  readonly audioBase64: string
  readonly providerId?: SpeechProviderId
  readonly language?: string
}

/** Current provider choices and audio intake limits. */
export interface SpeechCatalog extends SpeechSnapshot {
  /** 旧宿主缺少此标记时客户端不得开启本地唤醒。 */
  readonly supportsLocalOnly?: boolean
  readonly maxAudioBytes: number
  readonly maxDurationSeconds: number
}
