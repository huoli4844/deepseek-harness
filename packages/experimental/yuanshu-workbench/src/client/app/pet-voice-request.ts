/** 桌宠发起的单次语音意图；只在同一桌面应用的窗口切换间暂存。 */

/** 语音对话发送识别结果，听写只写入草稿。 */
export type PetVoiceAction = 'dialogue' | 'dictation'

const key = 'yuanshu-pet-voice-requested'
const eventName = 'dsh:voice-input-request'

/** 保存本次点击的意图，供新打开的极简窗口读取。 */
export function queuePetVoice(action: PetVoiceAction): void {
  try { localStorage.setItem(key, action) } catch { /* 受限存储时仍可打开文字对话。 */ }
}

/** 读取尚未交给语音插件的意图。 */
export function pendingPetVoice(): PetVoiceAction | null {
  try {
    const value = localStorage.getItem(key)
    return value === 'dialogue' || value === 'dictation' ? value : null
  } catch { return null }
}

/** 清理已交付或失败的意图，避免下次打开窗口意外录音。 */
export function clearPetVoice(): void {
  try { localStorage.removeItem(key) } catch { /* 无法存储时无待清理状态。 */ }
}

/** 已挂载的语音插件通过事件详情确认接收，工作台不直接操作其 DOM。 */
export function requestVoiceInput(sessionId: string, mode: PetVoiceAction): boolean {
  const detail = { sessionId, mode, accepted: false }
  window.dispatchEvent(new CustomEvent(eventName, { detail }))
  return detail.accepted
}
