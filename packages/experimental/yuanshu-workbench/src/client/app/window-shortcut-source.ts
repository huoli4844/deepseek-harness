/** 快捷键设置唯一 I/O 入口；只通过桌面预加载桥读写。 */
import type { WindowMode } from './desktop-window-mode.ts'
import type { WindowShortcutSnapshot } from './window-shortcut-model.ts'

interface WindowShortcutBridge {
  shortcuts(): Promise<WindowShortcutSnapshot>
  setShortcut(mode: WindowMode, accelerator: string): Promise<WindowShortcutSnapshot>
  resetShortcut(mode: WindowMode): Promise<WindowShortcutSnapshot>
  recording(active: boolean): Promise<void>
}

function bridge(): WindowShortcutBridge {
  const desktop: unknown = Reflect.get(window, 'dshDesktop')
  const windowMode: unknown = typeof desktop === 'object' && desktop !== null ? Reflect.get(desktop, 'windowMode') : null
  if (typeof windowMode !== 'object' || windowMode === null) throw new Error('仅桌面应用支持模式快捷键')
  const shortcuts: unknown = Reflect.get(windowMode, 'shortcuts')
  const setShortcut: unknown = Reflect.get(windowMode, 'setShortcut')
  const resetShortcut: unknown = Reflect.get(windowMode, 'resetShortcut')
  const recording: unknown = Reflect.get(windowMode, 'recording')
  if (typeof shortcuts !== 'function' || typeof setShortcut !== 'function' || typeof resetShortcut !== 'function'
    || typeof recording !== 'function') {
    throw new Error('请更新桌面应用后设置快捷键')
  }
  return {
    shortcuts: () => Promise.resolve(Reflect.apply(shortcuts, windowMode, [])),
    setShortcut: (mode, accelerator) => Promise.resolve(Reflect.apply(setShortcut, windowMode, [mode, accelerator])),
    resetShortcut: mode => Promise.resolve(Reflect.apply(resetShortcut, windowMode, [mode])),
    recording: active => Promise.resolve(Reflect.apply(recording, windowMode, [active])).then(() => {}),
  }
}

/** 读取当前注册结果。 */
export function loadWindowShortcuts(): Promise<WindowShortcutSnapshot> { return bridge().shortcuts() }
/** 保存并注册新组合。 */
export function saveWindowShortcut(mode: WindowMode, value: string): Promise<WindowShortcutSnapshot> {
  return bridge().setShortcut(mode, value)
}
/** 恢复当前模式的系统默认组合。 */
export function resetWindowShortcut(mode: WindowMode): Promise<WindowShortcutSnapshot> {
  return bridge().resetShortcut(mode)
}
/** 录制期间释放已注册的本应用组合。 */
export function setWindowShortcutRecording(active: boolean): Promise<void> { return bridge().recording(active) }
