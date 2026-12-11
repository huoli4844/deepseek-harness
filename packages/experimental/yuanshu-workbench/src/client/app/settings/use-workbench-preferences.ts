/** 设置状态容器：统一管理本机偏好与员工云端配置，不渲染页面或直接访问业务接口。 */
import { useEffect, useState } from 'react'
import { usePersonalConfig } from '../../modules/personal-config/index.ts'
import type { WorkbenchSettingsSource, WorkbenchTheme, WorkbenchTextSize } from '../SettingsDialog.tsx'
import { readAppearancePreferences, saveAppearancePreferences } from '../appearance-preferences.ts'
import { useAssistantPreferences } from '../assistant-preferences.ts'
import { useDesktopPetPreferences } from '../desktop-pet.ts'
import { useMenuPermissions } from '../use-menu-permissions.ts'
import { useHostTheme } from '../use-host-theme.ts'

/** 每个插件只挂载一个容器；原生设置与工作台共享它的回调和同步队列。 */
export function useWorkbenchPreferences(source?: WorkbenchSettingsSource, sessionId?: string) {
  const [theme, setTheme] = useState<WorkbenchTheme>(() => readAppearancePreferences().theme)
  const [textSize, setTextSize] = useState<WorkbenchTextSize>(() => readAppearancePreferences().textSize)
  const assistant = useAssistantPreferences()
  const desktopPet = useDesktopPetPreferences()
  const menuPermissions = useMenuPermissions()
  const hostTheme = useHostTheme()
  const resolvedTheme = hostTheme
  useEffect(() => { saveAppearancePreferences({ theme, textSize }) }, [theme, textSize])
  const personalConfig = usePersonalConfig({ theme, textSize, assistant: assistant.preferences,
    onTheme: setTheme, onTextSize: setTextSize, onAssistant: assistant.update, source, sessionId })
  return { theme, textSize, resolvedTheme, assistant, desktopPet, menuPermissions, personalConfig }
}
