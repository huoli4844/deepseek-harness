// @vitest-environment jsdom
/** 设置页冒烟：外观由宿主管理，工作模式不再提供旧形象设置。 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { SettingsDialog } from '../src/client/app/SettingsDialog.tsx'
import { zh } from '../src/client/core/locales/locales.ts'
import type { WorkbenchT } from '../src/client/app/page-api.ts'

vi.mock('@deepseek-ai/dsh-yuanshu-doclib/client', () => ({ en: {}, zh: {} }))
afterEach(cleanup)
const strings: Readonly<Record<string, string>> = zh
const t: WorkbenchT = key => strings[key] ?? key

it('旧主题偏好不再显示独立主题选择器', () => {
  const onTheme = vi.fn()
  render(<SettingsDialog open onClose={() => {}} t={t}
    theme="pine" resolvedTheme="light" onTheme={onTheme}
    textSize="normal" onTextSize={() => {}} />)

  expect(screen.getByText(/跟随系统设置中的主题与字体/)).toBeTruthy()
  expect(screen.queryByRole('group', { name: '主题' })).toBeNull()
  expect(onTheme).not.toHaveBeenCalled()
})

it('工作台模式设置独立显示在模式页', () => {
  render(<SettingsDialog open onClose={() => {}} t={t}
    theme="light" resolvedTheme="light" onTheme={() => {}}
    textSize="normal" onTextSize={() => {}} />)
  expect(screen.queryByRole('group', { name: '工作台模式' })).toBeNull()
  fireEvent.click(screen.getByRole('tab', { name: '模式' }))
  expect(screen.getByRole('group', { name: '工作台模式' })).toBeTruthy()
  expect(screen.queryByRole('region', { name: '桌面宠物' })).toBeNull()
  expect(screen.queryByRole('group', { name: '主题' })).toBeNull()
})
