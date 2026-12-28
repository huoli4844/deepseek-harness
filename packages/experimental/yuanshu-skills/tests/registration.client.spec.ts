// @vitest-environment jsdom
/** 各租户统一注册元枢市场入口，并校验已安装插件读取器。 */
import { Context, Service } from '@deepseek-ai/cordis'
import { LocaleRuntime } from '@deepseek-ai/dsh-client-locale/client'
import { SlotRegistry } from '@deepseek-ai/dsh-client-ui-renderer/client'
import { afterEach, expect, it, vi } from 'vitest'
import { apply, inject } from '../src/client/index.ts'

class RemoteStub extends Service {
  constructor(ctx: Context) { super(ctx, 'remote') }
}

vi.mock('../src/client/SkillsMarket.tsx', () => ({ SkillsMarket: () => null }))
afterEach(() => { localStorage.clear(); vi.unstubAllGlobals() })

async function mount() {
  const ctx = new Context()
  await ctx.plugin(SlotRegistry)
  ctx.provide('locale', new LocaleRuntime(ctx))
  ctx.provide('layout', {} as never)
  const slots = ctx.get('slots')!
  slots.register({ name: 'root', inject: () => ({}), children: {
    main: { kind: 'keyed', scope: 'root' }, 'sidebar.panellist': { kind: 'list', scope: 'root' },
  } }, ({ renderSlot }) => { void renderSlot; return null })
  const plugin = ctx.plugin({ inject, apply })
  await plugin.await()
  return { plugin, slots }
}

it('航宇智造租户也正常显示元枢市场页面', async () => {
  localStorage.setItem('yuanshu-active-tenant', '12')
  localStorage.setItem('yuanshu-login-landing', '12:yuanshu-hangyu')
  const { plugin, slots } = await mount()
  expect(slots.entries('main').map(entry => entry.options.key)).toEqual(['yuanshu-skills'])
  expect(slots.entries('sidebar.panellist')).toHaveLength(1)
  await plugin.dispose()
})

it('其他租户正常显示元枢市场页面', async () => {
  localStorage.setItem('yuanshu-active-tenant', '3')
  localStorage.setItem('yuanshu-login-landing', '3:conversation')
  const { plugin, slots } = await mount()
  expect(slots.entries('main').map(entry => entry.options.key)).toEqual(['yuanshu-skills'])
  await plugin.dispose()
})

it('已安装插件页签读取本机插件，且不依赖对 remote.pluginManager 的注入', async () => {
  const ctx = new Context()
  await ctx.plugin(SlotRegistry)
  ctx.provide('locale', new LocaleRuntime(ctx))
  ctx.provide('layout', {} as never)
  await ctx.plugin(RemoteStub)
  const listBundles = vi.fn(async () => ({
    ok: true,
    value: [
      { name: 'dsh-context', version: '0.95.3', enabled: true, installed: true, description: '上下文' },
      { name: 'not-installed', version: '1.0.0', enabled: false, installed: false },
    ],
  }))
  ctx.provide('remote.pluginManager', { listBundles })
  const slots = ctx.get('slots')!
  slots.register({ name: 'root', inject: () => ({}), children: {
    main: { kind: 'keyed', scope: 'root' }, 'sidebar.panellist': { kind: 'list', scope: 'root' },
  } }, ({ renderSlot }) => { void renderSlot; return null })
  const plugin = ctx.plugin({ inject, apply })
  await plugin.await()
  const face = slots.entries('main')[0]!.inject!() as {
    loadPlugins: () => Promise<readonly { name: string; version: string; description: string; enabled: boolean }[]>
  }
  await expect(face.loadPlugins()).resolves.toEqual([
    { name: 'dsh-context', version: '0.95.3', description: '上下文', enabled: true },
  ])
  expect(listBundles).toHaveBeenCalledWith({})
  await plugin.dispose()
})

it('已安装插件页签合并当前租户动态挂载的插件并按包名去重', async () => {
  localStorage.setItem('workbench-client-token', 'token')
  localStorage.setItem('yuanshu-active-tenant', '3')
  const ctx = new Context()
  await ctx.plugin(SlotRegistry)
  ctx.provide('locale', new LocaleRuntime(ctx))
  ctx.provide('layout', {} as never)
  await ctx.plugin(RemoteStub)
  ctx.provide('remote.pluginManager', {
    listBundles: vi.fn(async () => ({
      ok: true,
      value: [{ name: 'dsh-context', version: '0.95.3', enabled: true, installed: true, description: '上下文' }],
    })),
  })
  const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => Response.json({
    data: {
      tenant: '3',
      plugins: [
        { id: 'dsh-yuanshu-human-center', name: '@deepseek-ai/dsh-yuanshu-human-center', version: '0.4.0-rc.1',
          description: '元枢人力工作台独立插件', enabled: true },
        { id: 'dsh-context', name: 'dsh-context', version: '0.95.3', description: '重复项', enabled: true },
      ],
      available: [],
    },
  }))
  vi.stubGlobal('fetch', fetchMock)
  const slots = ctx.get('slots')!
  slots.register({ name: 'root', inject: () => ({}), children: {
    main: { kind: 'keyed', scope: 'root' }, 'sidebar.panellist': { kind: 'list', scope: 'root' },
  } }, ({ renderSlot }) => { void renderSlot; return null })
  const plugin = ctx.plugin({ inject, apply })
  await plugin.await()
  const face = slots.entries('main')[0]!.inject!() as {
    loadPlugins: () => Promise<readonly { name: string; version: string; description: string; enabled: boolean }[]>
  }
  await expect(face.loadPlugins()).resolves.toEqual([
    { name: 'dsh-context', version: '0.95.3', description: '上下文', enabled: true },
    { name: '@deepseek-ai/dsh-yuanshu-human-center', version: '0.4.0-rc.1',
      description: '元枢人力工作台独立插件', enabled: true },
  ])
  expect(fetchMock).toHaveBeenCalledWith('/yuanshu-tenant/state', expect.objectContaining({ method: 'GET' }))
  const headers = new Headers(fetchMock.mock.calls[0]?.[1]?.headers)
  expect(headers.get('authorization')).toBe('Bearer token')
  expect(headers.get('x-active-tenant')).toBe('3')
  await plugin.dispose()
})
