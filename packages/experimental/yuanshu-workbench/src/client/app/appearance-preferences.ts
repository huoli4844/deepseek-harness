/** 工作台外观偏好只保存在本机浏览器存储，不写入业务接口或保存凭据。 */
import type { WorkbenchTextSize, WorkbenchTheme } from './SettingsDialog.tsx'

const key = 'yuanshu-workbench-appearance-v1'

/** 本机持久化的主题与字号。 */
export interface AppearancePreferences {
  readonly theme: WorkbenchTheme
  readonly textSize: WorkbenchTextSize
}

const defaults: AppearancePreferences = { theme: 'system', textSize: 'normal' }

/** 读取并校验已保存设置；损坏数据回退到默认值。 */
export function readAppearancePreferences(storage: Pick<Storage, 'getItem'> = globalThis.localStorage): AppearancePreferences {
  try {
    const parsed: unknown = JSON.parse(storage.getItem(key) ?? '{}')
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return defaults
    const value = parsed as Record<string, unknown>
    const theme = value.theme === 'light' || value.theme === 'dark' || value.theme === 'system'
      || value.theme === 'pine' || value.theme === 'sand' || value.theme === 'plum' ? value.theme : defaults.theme
    const textSize = value.textSize === 'small' || value.textSize === 'normal' || value.textSize === 'large'
      ? value.textSize : defaults.textSize
    return { theme, textSize }
  } catch { return defaults }
}

/** 点击设置时写入本机持久存储，写入失败仍即时应用。 */
export function saveAppearancePreferences(value: AppearancePreferences,
  storage: Pick<Storage, 'setItem'> = globalThis.localStorage): void {
  try { storage.setItem(key, JSON.stringify(value)) } catch { /* 浏览器存储受限时保留当前会话的设置。 */ }
}
