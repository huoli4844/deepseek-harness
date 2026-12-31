// @vitest-environment jsdom
/** 模式快捷键设置录制、冲突提示与保存状态测试。 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { WindowModeShortcuts } from '../src/client/app/WindowModeShortcuts.tsx'

const defaults = { platform: 'macos' as const, bindings: {
  workbench: 'Command+Alt+1', chat: 'Command+Alt+2', pet: 'Command+Alt+3',
}, unavailable: [] }

afterEach(() => { cleanup(); vi.unstubAllGlobals() })

it('录制新组合前暂停全局快捷键，保存后恢复', async () => {
  const recording = vi.fn().mockResolvedValue(undefined)
  let current = defaults
  const setShortcut = vi.fn().mockImplementation(async () => {
    current = { ...defaults, bindings: { ...defaults.bindings, chat: 'Command+Alt+P' } }
    return current
  })
  vi.stubGlobal('dshDesktop', { windowMode: { shortcuts: vi.fn(async () => current),
    setShortcut, resetShortcut: vi.fn(), recording } })
  render(<WindowModeShortcuts />)
  const button = await screen.findByRole('button', { name: '设置极简对话快捷键' })
  expect(screen.queryByRole('button', { name: '设置数字人小窗快捷键' })).toBeNull()
  fireEvent.click(button)
  await waitFor(() => { expect(recording).toHaveBeenCalledWith(true) })
  fireEvent.keyDown(button, { code: 'KeyP', key: 'p', metaKey: true, altKey: true })
  await waitFor(() => { expect(setShortcut).toHaveBeenCalledWith('chat', 'Command+Alt+P') })
  await waitFor(() => { expect(recording).toHaveBeenCalledWith(false) })
  await waitFor(() => { expect(button.textContent).toBe('⌘⌥P') })
})

it('重复组合和无系统修饰键时保留录制状态', async () => {
  const setShortcut = vi.fn()
  vi.stubGlobal('dshDesktop', { windowMode: { shortcuts: vi.fn().mockResolvedValue(defaults),
    setShortcut, resetShortcut: vi.fn(), recording: vi.fn().mockResolvedValue(undefined) } })
  render(<WindowModeShortcuts />)
  const button = await screen.findByRole('button', { name: '设置极简对话快捷键' })
  fireEvent.click(button)
  await screen.findByText('请按新组合…')
  fireEvent.keyDown(button, { code: 'Digit1', key: '1', metaKey: true, altKey: true })
  expect(screen.getByRole('alert').textContent).toContain('另一种')
  fireEvent.keyDown(button, { code: 'KeyP', key: 'p' })
  expect(screen.getByRole('alert').textContent).toContain('系统键')
  expect(setShortcut).not.toHaveBeenCalled()
})
