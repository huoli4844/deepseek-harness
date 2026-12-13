/** 本机工作台问答栏偏好；未配置时默认浮窗，已明确选择的布局继续保留。 */
import { useState } from 'react'

export interface AssistantPreferences {
  placement: 'embedded' | 'floating'
  closeOnKnowledge: boolean
  hideOnLeave: boolean
  openOnEdge: boolean
}
const key = 'yuanshu-workbench-assistant-preferences'
const defaults: AssistantPreferences = { placement: 'floating', closeOnKnowledge: false, openOnEdge: false, hideOnLeave: false }

function readPreferences(): AssistantPreferences {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? '{}') as Partial<AssistantPreferences> | null
    return { placement: value?.placement === 'embedded' ? 'embedded' : 'floating',
      hideOnLeave: value?.hideOnLeave === true,
      closeOnKnowledge: value?.closeOnKnowledge === true, openOnEdge: value?.openOnEdge === true }
  } catch { return defaults }
}

export function useAssistantPreferences() {
  const [preferences, setPreferences] = useState(readPreferences)
  const update = (value: AssistantPreferences) => {
    setPreferences(value)
    try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* 存储受限时仍即时应用。 */ }
  }
  return { preferences, update }
}
