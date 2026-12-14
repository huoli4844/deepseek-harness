/** 共享浏览器音频能力，不加载对话框、输入控件和插槽。 */
export { CaptureFailure, ContinuousCapture, audioBase64, createBrowserSpeaker, encodeWave,
  DEFAULT_VAD, VoiceActivityDetector } from '@deepseek-ai/dsh-client-audio-runtime'
export type { CaptureFailureKind, CaptureHandlers, ContinuousCaptureOptions, Speaker, VadOptions, VadTransition }
  from '@deepseek-ai/dsh-client-audio-runtime'
