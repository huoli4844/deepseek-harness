/** 浏览器音频 I/O 基础能力；不注册 Cordis 服务、界面或模型行为。 */
export { CaptureFailure, ContinuousCapture } from './capture.ts'
export type { CaptureFailureKind, CaptureHandlers, ContinuousCaptureOptions } from './capture.ts'
export { createBrowserSpeaker } from './tts.ts'
export type { Speaker } from './tts.ts'
export { DEFAULT_VAD, VoiceActivityDetector } from './vad.ts'
export type { VadOptions, VadTransition } from './vad.ts'
export { audioBase64, encodeWave } from './wav.ts'
