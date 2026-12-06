// @vitest-environment jsdom
/** 设置页主题选项冒烟：预览、选择与当前弹窗配色只消费本地状态。 */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { SettingsDialog } from '../src/client/app/SettingsDialog.tsx'
import appearance from '../src/client/app/workbench-appearance.module.css'
import { zh } from '../src/client/core/locales/locales.ts'
import type { WorkbenchT } from '../src/client/app/page-api.ts'

afterEach(cleanup)
const strings: Readonly<Record<string, string>> = zh
const t: WorkbenchT = key => strings[key] ?? key

it('三套新增主题均可选择，当前主题应用到设置弹窗', () => {
  const onTheme = vi.fn()
  render(<SettingsDialog open onClose={() => {}} t={t}
    theme="pine" resolvedTheme="light" onTheme={onTheme}
    textSize="normal" onTextSize={() => {}} />)

  const themes = screen.getByRole('group', { name: '主题' })
  expect(within(themes).getAllByRole('button')).toHaveLength(6)
  expect(screen.getByRole('dialog').classList.contains(appearance.pine ?? '')).toBe(true)
  expect(within(themes).getByRole('button', { name: '松绿' }).getAttribute('aria-pressed')).toBe('true')
  fireEvent.click(within(themes).getByRole('button', { name: '暖砂' }))
  expect(onTheme).toHaveBeenCalledWith('sand')
  fireEvent.click(within(themes).getByRole('button', { name: '夜紫' }))
  expect(onTheme).toHaveBeenCalledWith('plum')
})

it('工作台模式设置独立显示在模式页', () => {
  render(<SettingsDialog open onClose={() => {}} t={t}
    theme="light" resolvedTheme="light" onTheme={() => {}}
    textSize="normal" onTextSize={() => {}}
    desktopPet={{ preferences: { enabled: false, character: 'cat', position: 'right' }, update: vi.fn() }} />)
  expect(screen.queryByRole('group', { name: '工作台模式' })).toBeNull()
  fireEvent.click(screen.getByRole('tab', { name: '模式' }))
  expect(screen.getByRole('group', { name: '工作台模式' })).toBeTruthy()
  expect(screen.getByRole('region', { name: '桌面宠物' })).toBeTruthy()
  expect(screen.queryByRole('group', { name: '主题' })).toBeNull()
})
