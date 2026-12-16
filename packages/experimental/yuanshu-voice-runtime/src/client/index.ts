/** 注册 `ctx.voice`，其他插件通过该接口取用采集与播报，不再各自实现。 */
import type { Context } from '@deepseek-ai/cordis'
import { VoiceRuntime } from './service.ts'

/**
 * Client plugin body: mount the shared voice runtime service.
 * @param ctx - client root context.
 */
export function apply(ctx: Context): void {
  ctx.plugin(VoiceRuntime)
}

export { SpeechFailure } from './failure.ts'
export type { SpeechFailureKind } from './failure.ts'
export type { VoiceListenOptions, VoiceListening, VoiceRuntime } from './service.ts'
export type { BrowserVoiceProfile, SpeakOptions, VoiceSelection, VoiceSpeaker } from './speaker.ts'
export type { SpeechStream } from './pcm-player.ts'
