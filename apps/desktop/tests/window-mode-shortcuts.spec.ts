/** 系统快捷键持久化与注册失败回退测试；不启动真实桌面窗口。 */
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it, onTestFinished, vi } from 'vitest'

const registered = vi.hoisted(() => new Map<string, () => void>())
const occupied = vi.hoisted(() => new Set<string>())
vi.mock('electron', () => ({ globalShortcut: {
  register: (key: string, callback: () => void) => {
    if (occupied.has(key) || registered.has(key)) return false
    registered.set(key, callback)
    return true
  },
  unregister: (key: string) => { registered.delete(key) },
} }))

const { WindowModeShortcuts, defaultWindowModeBindings, validWindowModeAccelerator } =
  await import('../src/window-mode-shortcuts.ts')

afterEach(() => { registered.clear(); occupied.clear() })

async function fixture(platform: 'macos' | 'windows' = 'macos') {
  const root = await mkdtemp(join(tmpdir(), 'window-mode-shortcuts-'))
  onTestFinished(() => rm(root, { recursive: true, force: true }))
  const activate = vi.fn()
  const shortcuts = new WindowModeShortcuts(root, platform, activate)
  await shortcuts.initialize()
  return { root, shortcuts, activate }
}

it('注册不同系统的默认组合并激活对应模式', async () => {
  const { shortcuts, activate } = await fixture('macos')
  expect(shortcuts.snapshot()).toEqual({ platform: 'macos', bindings: {
    workbench: 'Command+Alt+1', chat: 'Command+Alt+2', pet: 'Command+Alt+3',
  }, unavailable: [] })
  registered.get('Command+Alt+2')?.()
  expect(activate).toHaveBeenCalledWith('chat')
  shortcuts.dispose()
  expect(registered.size).toBe(0)
  expect(defaultWindowModeBindings('windows').chat).toBe('Control+Alt+2')
  expect(validWindowModeAccelerator('Command+Alt+2', 'windows')).toBe(false)
})

it('保存新组合后释放旧组合，重启可恢复', async () => {
  const { root, shortcuts } = await fixture('windows')
  await shortcuts.set('pet', 'Control+Alt+Shift+P')
  expect(registered.has('Control+Alt+3')).toBe(false)
  expect(registered.has('Control+Alt+Shift+P')).toBe(true)
  expect(JSON.parse(await readFile(join(root, 'desktop/window-mode-shortcuts.json'), 'utf8'))).toMatchObject({
    windows: { pet: 'Control+Alt+Shift+P' },
  })
  shortcuts.dispose()
  const restarted = new WindowModeShortcuts(root, 'windows', vi.fn())
  await restarted.initialize()
  expect(restarted.snapshot().bindings.pet).toBe('Control+Alt+Shift+P')
  await restarted.reset('pet')
  expect(restarted.snapshot().bindings.pet).toBe('Control+Alt+3')
  restarted.dispose()
})

it('重复或系统占用时保留旧组合与保存值', async () => {
  const { root, shortcuts } = await fixture()
  await expect(shortcuts.set('pet', 'Command+Alt+2')).rejects.toThrow('另一种')
  occupied.add('Command+Alt+P')
  await expect(shortcuts.set('pet', 'Command+Alt+P')).rejects.toThrow('占用')
  expect(registered.has('Command+Alt+3')).toBe(true)
  await expect(readFile(join(root, 'desktop/window-mode-shortcuts.json'), 'utf8')).rejects.toMatchObject({ code: 'ENOENT' })
  shortcuts.dispose()
})

it('启动时遇到被系统占用的默认组合会显示不可用，允许稍后重试', async () => {
  occupied.add('Command+Alt+1')
  const { shortcuts } = await fixture()
  expect(shortcuts.snapshot().unavailable).toContain('workbench')
  occupied.delete('Command+Alt+1')
  await shortcuts.reset('workbench')
  expect(shortcuts.snapshot().unavailable).not.toContain('workbench')
  shortcuts.dispose()
})

it('录制期间释放组合，结束后恢复注册', async () => {
  const { shortcuts } = await fixture()
  shortcuts.recording(true)
  expect(registered.size).toBe(0)
  shortcuts.recording(false)
  expect(registered.size).toBe(3)
  shortcuts.dispose()
})
