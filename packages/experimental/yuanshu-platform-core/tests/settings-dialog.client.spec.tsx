// @vitest-environment jsdom
/** 设置页冒烟：只保留工作模式、业务设置和个人配置三个分类。 */
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { SettingsDialog } from '../src/client/app/SettingsDialog.tsx'
import { zh } from '../src/client/core/locales/locales.ts'
import type { WorkbenchT } from '../src/client/app/page-api.ts'

vi.mock('@deepseek-ai/dsh-yuanshu-doclib/client', () => ({ en: {}, zh: {} }))
afterEach(cleanup)
const strings: Readonly<Record<string, string>> = zh
const t: WorkbenchT = key => strings[key] ?? key

it('设置页不再提供外观分类，默认显示工作模式', () => {
  render(<SettingsDialog open onClose={() => {}} t={t} />)

  expect(screen.getAllByRole('tab').map(tab => tab.textContent)).toEqual(['模式', '个人配置'])
  expect(screen.getByRole('group', { name: '工作台模式' })).toBeTruthy()
  expect(screen.queryByRole('region', { name: '桌面宠物' })).toBeNull()
})
