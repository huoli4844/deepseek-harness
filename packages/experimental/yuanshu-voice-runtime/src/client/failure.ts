/** 播报失败的类型；由调用方映射成本地化文案。 */
export type SpeechFailureKind = 'unavailable' | 'failed'

/** 播报失败；message 保持类型名，避免把英文句子散落到界面。 */
export class SpeechFailure extends Error {
  constructor(readonly kind: SpeechFailureKind) {
    super(kind)
    this.name = 'SpeechFailure'
  }
}
