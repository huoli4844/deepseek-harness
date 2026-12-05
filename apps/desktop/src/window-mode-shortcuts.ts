/** 三种工作台模式的系统级快捷键；只管理本机注册和独立偏好文件。 */
import { mkdir, readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { globalShortcut } from 'electron'
import { writeFileAtomic } from '@deepseek-ai/dsh-atomic-write'
import type { DesktopWindowMode, WindowModeShortcutSnapshot } from './ipc.ts'

const modes: readonly DesktopWindowMode[] = ['workbench', 'chat', 'pet']
type Bindings = Record<DesktopWindowMode, string>

/** 为当前系统选择不会覆盖常见编辑操作的默认组合。 */
export function defaultWindowModeBindings(platform: 'macos' | 'windows'): Bindings {
  const prefix = platform === 'macos' ? 'Command+Alt+' : 'Control+Alt+'
  return { workbench: `${prefix}1`, chat: `${prefix}2`, pet: `${prefix}3` }
}

/** 限制录制范围，避免全局拦截常见单键和系统保留组合。 */
export function validWindowModeAccelerator(value: unknown, platform: 'macos' | 'windows'): value is string {
  if (typeof value !== 'string') return false
  const prefix = platform === 'macos' ? 'Command+Alt+' : 'Control+Alt+'
  return new RegExp(`^${prefix.replaceAll('+', '\\+')}(?:Shift\\+)?(?:[A-Z0-9]|F(?:[1-9]|1[0-2]))$`, 'u').test(value)
}

/** 主进程唯一的快捷键配置与注册控制器。 */
export class WindowModeShortcuts {
  private readonly path: string
  private readonly defaults: Bindings
  private bindings: Bindings
  private readonly unavailable = new Set<DesktopWindowMode>()
  private saving: Promise<void> = Promise.resolve()
  private suspended = false

  constructor(userData: string, private readonly platform: 'macos' | 'windows',
    private readonly activate: (mode: DesktopWindowMode) => void) {
    this.path = join(userData, 'desktop', 'window-mode-shortcuts.json')
    this.defaults = defaultWindowModeBindings(platform)
    this.bindings = { ...this.defaults }
  }

  /** 读取保存值并逐个注册；单个失效值回退到对应默认组合。 */
  async initialize(): Promise<void> {
    try {
      const raw: unknown = JSON.parse(await readFile(this.path, 'utf8'))
      if (typeof raw === 'object' && raw !== null && !Array.isArray(raw)) {
        const stored: unknown = Reflect.get(raw, this.platform)
        if (typeof stored === 'object' && stored !== null && !Array.isArray(stored)) {
          for (const mode of modes) {
            const value: unknown = Reflect.get(stored, mode)
            if (validWindowModeAccelerator(value, this.platform)) this.bindings[mode] = value
          }
        }
      }
    } catch (error) {
      const code: unknown = typeof error === 'object' && error !== null ? Reflect.get(error, 'code') : undefined
      if (code !== 'ENOENT') console.warn('window mode shortcuts: preferences unavailable', error)
    }
    for (const mode of modes) this.register(mode)
  }

  /** 报告已保存组合和当前系统是否成功注册。 */
  snapshot(): WindowModeShortcutSnapshot {
    return { platform: this.platform, bindings: { ...this.bindings },
      unavailable: [...this.unavailable] }
  }

  /** 录制时释放本应用组合，避免系统在输入控件收到按键前执行切换。 */
  recording(active: boolean): void {
    if (this.suspended === active) return
    if (active) {
      for (const mode of modes) if (!this.unavailable.has(mode)) globalShortcut.unregister(this.bindings[mode])
      this.suspended = true
      return
    }
    this.suspended = false
    this.unavailable.clear()
    for (const mode of modes) this.register(mode)
  }

  /** 新组合注册与落盘都成功后才释放旧组合。 */
  async set(mode: DesktopWindowMode, accelerator: string): Promise<WindowModeShortcutSnapshot> {
    const task = this.saving.then(() => this.replace(mode, accelerator))
    this.saving = task.then(() => {}, () => {})
    return task
  }

  private async replace(mode: DesktopWindowMode, accelerator: string): Promise<WindowModeShortcutSnapshot> {
    if (!modes.includes(mode) || !validWindowModeAccelerator(accelerator, this.platform)) {
      throw new Error('快捷键须包含系统修饰键和 Alt，可选 Shift，再加字母、数字或 F1–F12')
    }
    if (modes.some(other => other !== mode && this.bindings[other] === accelerator)) {
      throw new Error('该快捷键已用于另一种工作台模式')
    }
    const previous = this.bindings[mode]
    if (previous === accelerator && !this.unavailable.has(mode)) return this.snapshot()
    if (!globalShortcut.register(accelerator, () => { this.activate(mode) })) {
      throw new Error('该快捷键已被系统或其他应用占用')
    }
    try {
      await mkdir(dirname(this.path), { recursive: true, mode: 0o700 })
      let existing: unknown = null
      try { existing = JSON.parse(await readFile(this.path, 'utf8')) } catch { /* 缺失或损坏时写入新的受控配置。 */ }
      const document = typeof existing === 'object' && existing !== null && !Array.isArray(existing) ? existing : {}
      const raw = { ...document, version: 1, [this.platform]: { ...this.bindings, [mode]: accelerator } }
      await writeFileAtomic(this.path, `${JSON.stringify(raw, null, 2)}\n`, { mode: 0o600 })
    } catch (error) {
      globalShortcut.unregister(accelerator)
      throw new Error('快捷键保存失败，请重试', { cause: error })
    }
    if (!this.suspended && !this.unavailable.has(mode)) globalShortcut.unregister(previous)
    if (this.suspended) globalShortcut.unregister(accelerator)
    this.bindings[mode] = accelerator
    this.unavailable.delete(mode)
    return this.snapshot()
  }

  /** 恢复当前系统对应模式的默认组合。 */
  reset(mode: DesktopWindowMode): Promise<WindowModeShortcutSnapshot> {
    return this.set(mode, this.defaults[mode])
  }

  /** 退出时释放仅由本控制器注册的全局组合。 */
  dispose(): void {
    if (!this.suspended) for (const mode of modes) if (!this.unavailable.has(mode)) globalShortcut.unregister(this.bindings[mode])
  }

  private register(mode: DesktopWindowMode): void {
    if (modes.some(other => other !== mode && this.bindings[other] === this.bindings[mode])
      || !globalShortcut.register(this.bindings[mode], () => { this.activate(mode) })) this.unavailable.add(mode)
  }
}
