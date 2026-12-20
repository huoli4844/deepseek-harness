/** 桌面窗口模式偏好：只调用桌面预加载桥，不接触 Electron 主进程。 */
import { useEffect, useState } from 'react'
import { resolveWorkbenchTranslate, type WorkbenchTranslate } from '../shared/workbench-text.ts'
import { avatarEnabled } from './avatar-enabled.ts'

/** 元枢工作台支持的窗口外形。 */
export type WindowMode = 'workbench' | 'chat' | 'pet'

const key = 'yuanshu-workbench-window-mode'

/** 当前窗口的外形由桌面宿主写入 URL，Web 端保持完整工作台。 */
export function currentWindowMode(): WindowMode {
  if (typeof window === 'undefined') return 'workbench'
  const bridge: unknown = Reflect.get(window, 'dshDesktop')
  if (typeof bridge === 'object' && bridge !== null) {
    const state: unknown = Reflect.get(bridge, 'windowMode')
    if (typeof state === 'object' && state !== null) {
      const current: unknown = Reflect.get(state, 'current')
      if (current === 'chat' || current === 'pet') return current
    }
  }
  const mode = new URLSearchParams(window.location.search).get('dsh-window-mode')
  return mode === 'chat' || mode === 'pet' ? mode : 'workbench'
}

function desktopBridge(): { windowMode: { set(mode: WindowMode): Promise<void> } } | undefined {
  const value: unknown = Reflect.get(window, 'dshDesktop')
  if (typeof value !== 'object' || value === null) return undefined
  const bridge: unknown = Reflect.get(value, 'windowMode')
  if (typeof bridge !== 'object' || bridge === null) return undefined
  const set: unknown = Reflect.get(bridge, 'set')
  if (typeof set !== 'function') return undefined
  return { windowMode: { set: mode => Promise.resolve(Reflect.apply(set, bridge, [mode])).then(() => {}) } }
}

/** 将数字人形象移动到屏幕坐标，并返回工具栏应展开的方向。
 * @param x - 目标屏幕横坐标。
 * @param y - 目标屏幕纵坐标。
 * @param translate - 当前语言的翻译函数；缺省回退中文。
 */
export function movePetWindow(x: number, y: number, translate?: WorkbenchTranslate): Promise<'top' | 'bottom' | 'left' | 'right'> {
  const t = resolveWorkbenchTranslate(translate)
  const value: unknown = Reflect.get(window, 'dshDesktop')
  if (typeof value !== 'object' || value === null) return Promise.reject(new Error(t('windowMode.error.petDragUnsupported')))
  const bridge: unknown = Reflect.get(value, 'windowMode')
  if (typeof bridge !== 'object' || bridge === null) return Promise.reject(new Error(t('windowMode.error.petDragUnsupported')))
  const move: unknown = Reflect.get(bridge, 'movePet')
  if (typeof move !== 'function') return Promise.reject(new Error(t('windowMode.error.petDragUnsupported')))
  return Promise.resolve(Reflect.apply(move, bridge, [x, y])).then((edge: unknown) => {
    if (edge !== 'top' && edge !== 'bottom' && edge !== 'left' && edge !== 'right') {
      throw new Error(t('windowMode.error.petPosition'))
    }
    return edge
  })
}

/** 展开数字人内的语音会话面板，并保持数字人小窗模式。
 * @param expanded - 是否展开语音面板。
 * @param translate - 当前语言的翻译函数；缺省回退中文。
 */
export function expandPetWindow(expanded: boolean, translate?: WorkbenchTranslate): Promise<void> {
  const t = resolveWorkbenchTranslate(translate)
  const value: unknown = Reflect.get(window, 'dshDesktop')
  if (typeof value !== 'object' || value === null) return Promise.reject(new Error(t('windowMode.error.petVoiceUnsupported')))
  const bridge: unknown = Reflect.get(value, 'windowMode')
  if (typeof bridge !== 'object' || bridge === null) return Promise.reject(new Error(t('windowMode.error.petVoiceUnsupported')))
  const expand: unknown = Reflect.get(bridge, 'expandPet')
  if (typeof expand !== 'function') return Promise.reject(new Error(t('windowMode.error.hostUpdate')))
  return Promise.resolve(Reflect.apply(expand, bridge, [expanded])).then(() => {})
}

/** 保存选择并让桌面宿主重建对应外形的主窗口。
 * @param mode - 目标窗口模式。
 * @param translate - 当前语言的翻译函数；缺省回退中文。
 */
export async function switchWindowMode(mode: WindowMode, translate?: WorkbenchTranslate): Promise<void> {
  const t = resolveWorkbenchTranslate(translate)
  if (mode === 'pet' && !avatarEnabled()) throw new Error(t('windowMode.error.avatarDisabled'))
  const bridge = desktopBridge()
  if (bridge === undefined) throw new Error(t('windowMode.error.standaloneUnsupported'))
  let previous: string | null = null
  try { previous = localStorage.getItem(key) } catch { /* 存储不可用不阻止窗口切换。 */ }
  try { localStorage.setItem(key, mode) } catch { /* 禁止存储时本次切换仍可使用。 */ }
  try { await bridge.windowMode.set(mode) }
  catch (error) {
    try {
      if (previous === null) localStorage.removeItem(key)
      else localStorage.setItem(key, previous)
    } catch { /* 无法恢复本地偏好时仍向界面报告切换失败。 */ }
    throw error
  }
}

/** 启动时恢复上次选择，避免每次重启都回到完整工作台。 */
export function useWindowMode() {
  const [mode] = useState(currentWindowMode)
  useEffect(() => {
    if (desktopBridge() === undefined) return
    const explicit = new URLSearchParams(window.location.search).has('dsh-window-mode')
    if (explicit) {
      try { localStorage.setItem(key, mode) } catch { /* 受限存储不影响当前窗口模式。 */ }
      return
    }
    if (mode !== 'workbench') return
    let saved: string | null = null
    try { saved = localStorage.getItem(key) } catch { return }
    if (saved === 'chat' || saved === 'pet') void switchWindowMode(saved).catch(() => {})
  }, [mode])
  return { mode, available: typeof window !== 'undefined' && desktopBridge() !== undefined }
}
