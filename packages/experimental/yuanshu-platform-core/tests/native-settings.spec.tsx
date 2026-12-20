// @vitest-environment jsdom
/** 原生设置接入测试：覆盖分类注册、共享修改和卸载，不依赖线上后台。 */
import { afterEach, expect, it, vi } from 'vitest'
import { act, cleanup, screen, waitFor } from '@testing-library/react'
import { SlotTestRuntime, usePinnedBrowserLanguages } from '@deepseek-ai/dsh-client-test-runtime'
import { LocaleRuntime } from '@deepseek-ai/dsh-client-locale/client'
import { registerWorkbenchSettings } from '../src/client/app/native-settings.tsx'
import type { WorkbenchSettingsSource } from '../src/client/app/SettingsDialog.tsx'
import { en, zh } from '../src/client/core/locales/locales.ts'

vi.mock('@deepseek-ai/dsh-yuanshu-doclib/client', () => ({ DoclibWorkbench: () => null, OutputSyncMount: () => null, en: {}, zh: {} }))

usePinnedBrowserLanguages('zh-CN')

const runtimes: SlotTestRuntime[] = []
afterEach(async () => {
  cleanup()
  for (const runtime of runtimes.splice(0)) await runtime.dispose()
  localStorage.clear()
  document.body.removeAttribute('data-ds-dark-theme')
  vi.unstubAllGlobals()
})

const source: WorkbenchSettingsSource = {
  loadAgents: async () => [], loadSkills: async () => [],
}

async function setup() {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ code: 401, message: '未登录' }, { status: 401 })))
  const runtime = await SlotTestRuntime.create()
  runtimes.push(runtime)
  const locale = new LocaleRuntime(runtime.ctx)
  locale.register('yuanshu.workbench', { en, zh })
  runtime.ctx.provide('locale', locale)
  runtime.slots.installLocale(locale)
  await runtime.declare({ 'shell.overlay': { kind: 'list', scope: 'root' }, 'settings.section': { kind: 'list', scope: 'root' } })
  let channel: ReturnType<typeof registerWorkbenchSettings> | undefined
  const handle = await runtime.mount({ inject: ['slots', 'locale'], apply(ctx) { channel = registerWorkbenchSettings(ctx, source) } })
  runtime.renderSlot('shell.overlay', {})
  if (!channel) throw new Error('设置通道没有注册')
  return { runtime, channel, handle, locale }
}

it('三类设置保留平级导航，正文配色跟随宿主，卸载后清空', async () => {
  const { runtime, channel, handle } = await setup()
  expect(runtime.slots.entriesOfSlot('settings.section').map(entry => entry.options.id)).toEqual([
    'yuanshu-mode', 'yuanshu-personalConfig', 'yuanshu-data-sync',
  ])
  runtime.renderSlot('settings.section', { close() {} }, { only: 'yuanshu-mode' })
  await screen.findByRole('group', { name: '工作台模式' })
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(screen.queryByRole('tablist')).toBeNull()
  expect(channel.preferences.getSnapshot()?.resolvedTheme).toBe('light')
  act(() => { document.body.setAttribute('data-ds-dark-theme', '') })
  await waitFor(() => { expect(channel.preferences.getSnapshot()?.resolvedTheme).toBe('dark') })
  await handle.dispose()
  expect(runtime.slots.entriesOfSlot('settings.section')).toHaveLength(0)
  expect(channel.preferences.getSnapshot()).toBeUndefined()
})

it('语言切换后设置分类标题与设置正文跟随当前语言', async () => {
  const { runtime, locale } = await setup()
  const labelOf = (id: string) => {
    const entry = runtime.slots.entriesOfSlot('settings.section').find(item => item.options.id === id)
    const label = entry?.options.label
    return typeof label === 'function' ? label() : label
  }
  expect(labelOf('yuanshu-mode')).toBe('工作模式')
  expect(labelOf('yuanshu-personalConfig')).toBe('个人配置')
  expect(labelOf('yuanshu-data-sync')).toBe('数据同步')
  act(() => { locale.setLocale('en') })
  expect(labelOf('yuanshu-mode')).toBe('Work mode')
  expect(labelOf('yuanshu-personalConfig')).toBe('Personal configuration')
  expect(labelOf('yuanshu-data-sync')).toBe('Data sync')
  runtime.renderSlot('settings.section', { close() {} }, { only: 'yuanshu-mode' })
  expect(await screen.findByRole('group', { name: 'Workbench mode' })).toBeTruthy()
})

it('助手会话与个人配置共用同一通道，切换设置分类不重建个人配置', async () => {
  const { runtime, channel } = await setup()
  const view = runtime.renderSlot('settings.section', { close() {} }, { only: 'yuanshu-mode' })
  await screen.findByRole('group', { name: '工作台模式' })
  const config = channel.preferences.getSnapshot()?.personalConfig.value
  act(() => { channel.session.set('assistant-session') })
  view.update({ close() {} }, { only: 'yuanshu-personalConfig' })
  expect(channel.preferences.getSnapshot()?.personalConfig.value).toBe(config)
  expect(screen.queryByRole('dialog')).toBeNull()
})
