// @vitest-environment jsdom
/** 元枢市场在航宇和其他租户下均注册主面板与侧栏入口。 */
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

it('航宇智造租户显示元枢市场页面', async () => {
  localStorage.setItem('yuanshu-active-tenant', '12')
  localStorage.setItem('yuanshu-login-landing', '12:yuanshu-hangyu')
  const { plugin, slots } = await mount()
  expect(slots.entries('main').map(entry => entry.options.key)).toEqual(['yuanshu-skills'])
  expect(slots.entries('sidebar.panellist').map(entry => entry.options.id)).toEqual(['yuanshu-skills'])
  await plugin.dispose()
})

it('其他租户也显示元枢市场页面', async () => {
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

it('已安装插件页签合并当前租户运行时挂载的插件', async () => {
  localStorage.setItem('workbench-client-token', 'token')
  localStorage.setItem('yuanshu-active-tenant', '5')
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    expect(String(input)).toBe('/yuanshu-tenant/state')
    return Response.json({ data: {
      tenant: '5',
      plugins: [
        { id: 'yuanshu-hangyu', name: '@deepseek-ai/dsh-yuanshu-hangyu', version: '0.3.0-rc.4', description: '运营监控中心', enabled: true },
        { id: 'duplicate', name: 'dsh-context', version: '0.95.3', description: '重复项', enabled: true },
      ],
      available: [
        { id: 'yuanshu-hangyu', name: '@deepseek-ai/dsh-yuanshu-hangyu', version: '0.3.0-rc.4', description: '运营监控中心', enabled: true },
        { id: 'yuanshu-extra', name: '@deepseek-ai/dsh-yuanshu-extra', version: '1.0.0', description: '其他租户插件', enabled: true },
      ],
    } })
  })
  vi.stubGlobal('fetch', fetchMock)
  const ctx = new Context()
  await ctx.plugin(SlotRegistry)
  ctx.provide('locale', new LocaleRuntime(ctx))
  ctx.provide('layout', {} as never)
  await ctx.plugin(RemoteStub)
  ctx.provide('remote.pluginManager', { listBundles: vi.fn(async () => ({
    ok: true,
    value: [{ name: 'dsh-context', version: '0.95.3', enabled: true, installed: true, description: '上下文' }],
  })) })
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
    { name: '@deepseek-ai/dsh-yuanshu-hangyu', version: '0.3.0-rc.4', description: '运营监控中心', enabled: true },
    { name: '@deepseek-ai/dsh-yuanshu-extra', version: '1.0.0', description: '其他租户插件', enabled: true },
  ])
  expect(fetchMock).toHaveBeenCalledOnce()
  await plugin.dispose()
  vi.unstubAllGlobals()
})
