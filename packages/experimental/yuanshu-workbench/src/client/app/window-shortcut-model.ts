/** 设置页快捷键录制的纯规则；不访问桌面桥或 React 状态。 */
import type { WindowMode } from './desktop-window-mode.ts'

/** 桌面宿主返回的三种系统级快捷键状态。 */
export interface WindowShortcutSnapshot {
  readonly platform: 'macos' | 'windows'
  readonly bindings: Readonly<Record<WindowMode, string>>
  readonly unavailable: readonly WindowMode[]
}

/** 把系统加速键组合显示成当前平台熟悉的写法。 */
export function displayWindowShortcut(value: string, platform: WindowShortcutSnapshot['platform']): string {
  if (platform === 'macos') return value.replace('Command', '⌘').replace('Control', '⌃')
    .replace('Alt', '⌥').replace('Shift', '⇧').replaceAll('+', '')
  return value.replace('Control', 'Ctrl')
}

/** 将一次按键录制为宿主允许的系统级组合。 */
export function shortcutFromKey(event: Pick<KeyboardEvent, 'code' | 'metaKey' | 'ctrlKey' | 'altKey' | 'shiftKey'>,
  platform: WindowShortcutSnapshot['platform']): string | null {
  if (platform === 'macos' ? !event.metaKey || !event.altKey || event.ctrlKey
    : !event.ctrlKey || !event.altKey || event.metaKey) return null
  let key: string
  if (/^Key[A-Z]$/u.test(event.code)) key = event.code.slice(3)
  else if (/^Digit[0-9]$/u.test(event.code)) key = event.code.slice(5)
  else if (/^F(?:[1-9]|1[0-2])$/u.test(event.code)) key = event.code
  else return null
  return `${platform === 'macos' ? 'Command' : 'Control'}+Alt+${event.shiftKey ? 'Shift+' : ''}${key}`
}
