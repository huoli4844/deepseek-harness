// @vitest-environment jsdom
/** Plugin activation owns its entry, launch selection, and teardown. */
import { Context, type Fiber } from '@deepseek-ai/cordis'
import { afterEach, expect, it, vi } from 'vitest'

// 资料库的构建产物依赖浏览器模块加载器，注册测试用轻量替身隔离它。
vi.mock('@deepseek-ai/dsh-yuanshu-doclib/client', () => ({
  DoclibWorkbench: () => null,
  en: {},
  zh: {},
}))
import { SlotRegistry } from '@deepseek-ai/dsh-client-ui-renderer/client'
import { LocaleRuntime } from '@deepseek-ai/dsh-client-locale/client'
import type { MainPanelId } from '@deepseek-ai/dsh-client-ui-layout/client'
import type { PropsRenderSlots } from '@deepseek-ai/dsh-client-ui-slots/client'
import { apply, inject } from '../src/client/index.ts'

const owners = new Set<Fiber>()

function FixtureFrame({ renderSlot }: PropsRenderSlots<'main' | 'sidebar.panellist'>) {
  return [
    renderSlot('main', {}, { entryKey: 'conversation' }),
    renderSlot('sidebar.panellist', { size: 16, active: false }),
  ]
}
afterEach(async () => {
  for (const owner of owners) await owner.dispose()
  owners.clear()
  vi.unstubAllGlobals()
  localStorage.clear()
})

it.each([false, true])('基础服务租户过滤（航宇租户：%s）', async (hangyuTenant) => {
  localStorage.clear()
  const tenant = hangyuTenant ? '12' : '8'
  localStorage.setItem('yuanshu-active-tenant', tenant)
  localStorage.setItem('workbench-client-token', 'fixture-token')
  if (hangyuTenant) {
    localStorage.setItem('yuanshu-login-landing', '12:yuanshu-hangyu')
  }
  const fetch = vi.fn(async () => Response.json({}))
  vi.stubGlobal('fetch', fetch)
  const root = new Context()
  let context: Context | undefined
  const owner = root.plugin((ctx: Context) => {
    context = ctx
  })
  owners.add(owner)
  await owner.await()
  if (context === undefined) throw new Error('the plugin fixture did not activate')
  const ctx = context
  await ctx.plugin(SlotRegistry).await()
  const slots = ctx.get('slots') as SlotRegistry
  const locale = new LocaleRuntime(ctx)
  ctx.provide('locale', locale)
  slots.register(
    {
      name: 'root',
      children: {
        main: { kind: 'keyed', scope: 'root' },
        'sidebar.panellist': { kind: 'list', scope: 'root' },
        'shell.overlay': { kind: 'list', scope: 'root' },
        'settings.section': { kind: 'list', scope: 'root' },
        'sidebar.brand.mark': { kind: 'single', scope: 'root' },
        'sidebar.brand.name': { kind: 'single', scope: 'root' },
        'conversation.hero.brand.mark': { kind: 'single', scope: 'root' },
      },
    },
    FixtureFrame,
  )
  slots.register({
    name: 'main', key: 'conversation',
    children: {
      'conversation.input.overlay': { kind: 'list', scope: 'session' },
      'conversation.input.dock': { kind: 'list', scope: 'session' },
      'conversation.hero.suggestions': { kind: 'list', scope: 'session' },
    },
  } as never, (() => null) as never)
  const selectPanel = vi.fn((id: MainPanelId | null) => {
    if (id !== null) expect(slots.entries('main').some(entry => entry.options.key === id)).toBe(true)
  })
  ctx.provide('layout', { selectPanel } as never)
  ctx.provide('uiWorkspace', {} as never)
  ctx.provide('sessions', {} as never)
  ctx.provide('workspaces', {} as never)
  ctx.provide('remote', {} as never)
  ctx.provide('remote.pluginManager', {} as never)
  ctx.provide('remote.agentPresets', {} as never)
  ctx.provide('remote.skills', {} as never)
  ctx.provide('remote.workspaceFiles', {} as never)
  ctx.provide('remote.session', {} as never)
  ctx.provide('remote.workspace', {} as never)
  const plugin = ctx.plugin({ inject, apply })
  await plugin.await()
  for (const path of ['employee-access', 'swagger-capabilities/login', 'mcp-capabilities/login']) {
    expect(fetch).toHaveBeenCalledWith(`/yuanshu-workbench/${path}`, expect.objectContaining({
      method: 'POST',
      headers: { authorization: 'Bearer fixture-token', 'X-Active-Tenant': tenant },
    }))
  }
  expect(selectPanel).not.toHaveBeenCalled()
  expect(slots.entries('main').map(entry => entry.options.key)).toEqual(['conversation', 'yuanshu-im'])
  expect(slots.entries('sidebar.panellist').map(entry => entry.options.id)).toEqual(['yuanshu-im'])
  expect(ctx.get('yuanshuAssistant')).toBeDefined()
  expect(slots.entries('sidebar.brand.mark')).toHaveLength(1)
  expect(slots.entries('sidebar.brand.name')).toHaveLength(1)
  expect(slots.entries('conversation.hero.brand.mark')).toHaveLength(1)
  expect(slots.entries('conversation.hero.suggestions')).toHaveLength(0)
  expect(slots.entries('settings.section')).toHaveLength(4)
  expect(slots.entries('settings.section').map(entry => entry.options.id)).toContain('yuanshu-personalConfig')
  if (hangyuTenant) {
    expect(slots.entries('conversation.input.overlay')).toHaveLength(0)
    expect(slots.entries('conversation.input.dock')).toHaveLength(0)
    expect(slots.entries('shell.overlay').map(entry => entry.options.id)).toEqual(['yuanshu-settings-owner'])
  } else {
    expect(slots.entries('conversation.input.overlay').map(entry => entry.options.id)).toContain('yuanshu-daily-report')
    expect(slots.entries('conversation.input.dock').map(entry => entry.options.id)).toContain('yuanshu-assistant-workspace')
    expect(slots.entries('settings.section').length).toBeGreaterThan(0)
  }
  await plugin.dispose()
  expect(slots.entries('main').map(entry => entry.options.key)).toEqual(['conversation'])
  expect(slots.entries('sidebar.panellist')).toHaveLength(0)
  expect(slots.entries('conversation.input.overlay')).toHaveLength(0)
  expect(slots.entries('conversation.input.dock')).toHaveLength(0)
  expect(slots.entries('conversation.hero.suggestions')).toHaveLength(0)
  expect(slots.entries('settings.section')).toHaveLength(0)
})
