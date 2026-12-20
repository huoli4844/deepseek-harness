// @vitest-environment jsdom
/** 平台图标与品牌名称展示测试：云端图标失败时保留随包元枢标志，英文模式显示后台名称的英文名。 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import platformLogo from '../src/client/assets/yuanshu-logo.svg'
import { localizeOemSystemName, OemBrandMark, OemBrandName, type OemBrandLocale } from '../src/client/app/OemBrand.tsx'
import type { WorkbenchT } from '../src/client/app/page-api.ts'
import { shellEn } from '../src/client/core/locales/shell-locales.ts'

afterEach(cleanup)
it('侧栏与首页共用 OEM 图标，加载失败后切换为本地平台标志', () => {
  const { container } = render(<OemBrandMark size={34} />)
  const icon = container.querySelector('img')
  expect(icon?.getAttribute('src')).toBe('/yuanshu-workbench/oem-configs/icon')
  expect(icon?.getAttribute('width')).toBe('34')
  if (!icon) throw new Error('平台图标没有渲染')
  fireEvent.error(icon)
  expect(icon.getAttribute('src')).toBe(platformLogo)
  expect(icon.getAttribute('alt')).toBe('')
})

it('后台中文系统名称在中文模式保留原文，英文模式显示对应英文名称', () => {
  expect(localizeOemSystemName('元枢 · AI 智慧领域大脑', 'zh')).toBe('元枢 · AI 智慧领域大脑')
  expect(localizeOemSystemName('元枢 · AI 智慧领域大脑', 'en')).toBe('TokenPivot Partner (TPPR)')
  expect(localizeOemSystemName('元枢·AI智慧领域大脑', 'en-US')).toBe('TokenPivot Partner (TPPR)')
  expect(localizeOemSystemName('其他后台中文名称', 'en')).toBe('TokenPivot Partner (TPPR)')
  expect(localizeOemSystemName('Existing English Name', 'en')).toBe('Existing English Name')
})

it('侧栏品牌名称随语言切换显示后台名称的英文版本', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => ({
    ok: true,
    json: async () => ({ system_name: '元枢 · AI 智慧领域大脑' }),
  })))
  try {
    let active = 'en'
    const listeners = new Set<() => void>()
    const locale: OemBrandLocale = {
      getSnapshot: () => ({ active }),
      subscribe: (listener) => { listeners.add(listener); return () => { listeners.delete(listener) } },
    }
    const strings: Record<string, string> = { ...shellEn }
    const t: WorkbenchT = (key, params) => {
      const template = strings[key] ?? key
      return params === undefined ? template : template.replace(/\{(\w+)\}/g, (match, name: string) =>
        name in params ? String(params[name]) : match)
    }
    render(<OemBrandName t={t} locale={locale} />)
    expect(await screen.findByText('TokenPivot Partner (TPPR)')).toBeDefined()
    expect(screen.getByText(shellEn['brand.workbench'])).toBeDefined()
    act(() => {
      active = 'zh'
      for (const listener of [...listeners]) listener()
    })
    expect(screen.getByText('元枢 · AI 智慧领域大脑')).toBeDefined()
  } finally {
    vi.unstubAllGlobals()
  }
})
