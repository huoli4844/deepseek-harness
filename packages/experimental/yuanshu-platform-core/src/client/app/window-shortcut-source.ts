/** 快捷键设置唯一 I/O 入口；只通过桌面预加载桥读写。 */
import type { WindowMode } from './desktop-window-mode.ts'
import type { WindowShortcutSnapshot } from './window-shortcut-model.ts'
import type { WorkbenchTranslate } from '../shared/workbench-text.ts'

interface WindowShortcutBridge {
  shortcuts(): Promise<WindowShortcutSnapshot>
  setShortcut(mode: WindowMode, accelerator: string): Promise<WindowShortcutSnapshot>
  resetShortcut(mode: WindowMode): Promise<WindowShortcutSnapshot>
  recording(active: boolean): Promise<void>
}

function bridge(t: WorkbenchTranslate): WindowShortcutBridge {
  const desktop: unknown = Reflect.get(window, 'dshDesktop')
  const windowMode: unknown = typeof desktop === 'object' && desktop !== null ? Reflect.get(desktop, 'windowMode') : null
  if (typeof windowMode !== 'object' || windowMode === null) {
    throw new Error(t('windowMode.shortcuts.desktopOnly'))
  }
  const shortcuts: unknown = Reflect.get(windowMode, 'shortcuts')
  const setShortcut: unknown = Reflect.get(windowMode, 'setShortcut')
  const resetShortcut: unknown = Reflect.get(windowMode, 'resetShortcut')
  const recording: unknown = Reflect.get(windowMode, 'recording')
  if (typeof shortcuts !== 'function' || typeof setShortcut !== 'function' || typeof resetShortcut !== 'function'
    || typeof recording !== 'function') {
    throw new Error(t('windowMode.shortcuts.updateDesktop'))
  }
  return {
    shortcuts: () => Promise.resolve(Reflect.apply(shortcuts, windowMode, [])),
    setShortcut: (mode, accelerator) => Promise.resolve(Reflect.apply(setShortcut, windowMode, [mode, accelerator])),
    resetShortcut: mode => Promise.resolve(Reflect.apply(resetShortcut, windowMode, [mode])),
    recording: active => Promise.resolve(Reflect.apply(recording, windowMode, [active])).then(() => {}),
  }
}

/** 读取当前注册结果。
 * @param t - 当前语言的翻译函数。
 */
export function loadWindowShortcuts(t: WorkbenchTranslate): Promise<WindowShortcutSnapshot> { return bridge(t).shortcuts() }
/** 保存并注册新组合。
 * @param mode - 目标窗口模式。
 * @param value - 桌面宿主接受的快捷键组合。
 * @param t - 当前语言的翻译函数。
 */
export function saveWindowShortcut(mode: WindowMode, value: string, t: WorkbenchTranslate): Promise<WindowShortcutSnapshot> {
  return bridge(t).setShortcut(mode, value)
}
/** 恢复当前模式的系统默认组合。
 * @param mode - 目标窗口模式。
 * @param t - 当前语言的翻译函数。
 */
export function resetWindowShortcut(mode: WindowMode, t: WorkbenchTranslate): Promise<WindowShortcutSnapshot> {
  return bridge(t).resetShortcut(mode)
}
/** 录制期间释放已注册的本应用组合。
 * @param active - 是否进入录制状态。
 * @param t - 当前语言的翻译函数。
 */
export function setWindowShortcutRecording(active: boolean, t: WorkbenchTranslate): Promise<void> {
  return bridge(t).recording(active)
}
