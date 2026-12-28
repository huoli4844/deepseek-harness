// @vitest-environment jsdom
/** 航宇租户不加载通用元枢市场；租户外仍注册市场入口。 */
import { Context, Service } from '@deepseek-ai/cordis'
import { LocaleRuntime } from '@deepseek-ai/dsh-client-locale/client'
import { SlotRegistry } from '@deepseek-ai/dsh-client-ui-renderer/client'
import { afterEach, expect, it, vi } from 'vitest'
vi.mock('@deepseek-ai/dsh-yuanshu-platform-core/client', () => ({
  isHangyuTenant: () => localStorage.getItem('yuanshu-active-tenant') !== null
    && localStorage.getItem('yuanshu-login-landing') === `${localStorage.getItem('yuanshu-active-tenant')}:yuanshu-hangyu`,
}))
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

it('航宇智造租户跳过元枢市场页面', async () => {
  localStorage.setItem('yuanshu-active-tenant', '12')
  localStorage.setItem('yuanshu-login-landing', '12:yuanshu-hangyu')
  const { plugin, slots } = await mount()
  expect(slots.entries('main')).toHaveLength(0)
  expect(slots.entries('sidebar.panellist')).toHaveLength(0)
  await plugin.dispose()
})

it('其他租户正常显示元枢市场页面', async () => {
  localStorage.setItem('yuanshu-active-tenant', '3')
  localStorage.setItem('yuanshu-login-landing', '3:conversation')
  const { plugin, slots } = await mount()
  expect(slots.entries('main').map(entry => entry.options.key)).toEqual(['yuanshu-skills'])
  await plugin.dispose()
})

it('已安装插件页签读取本机插件并隐藏安装包内置插件', async () => {
  localStorage.setItem('workbench-client-token', 'token')
  localStorage.setItem('yuanshu-active-tenant', '3')
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    if (url === '/yuanshu-tenant/state') {
      return Response.json({ data: { tenant: '3', plugins: [{
        id: 'dsh-yuanshu-demo', name: '@deepseek-ai/dsh-yuanshu-demo', version: '0.4.0-rc.1', description: '租户插件', enabled: true,
      }], available: [] } })
    }
    return Response.json({ data: { packages: ['@deepseek-ai/dsh-yuanshu-platform-core'] } })
  })
  vi.stubGlobal('fetch', fetchMock)
  const ctx = new Context()
  await ctx.plugin(SlotRegistry)
  ctx.provide('locale', new LocaleRuntime(ctx))
  ctx.provide('layout', {} as never)
  await ctx.plugin(RemoteStub)
  const listBundles = vi.fn(async () => ({
    ok: true,
    value: [
      { name: 'dsh-context', version: '0.95.3', enabled: true, installed: true, description: '上下文' },
      { name: '@deepseek-ai/dsh-yuanshu-platform-core', version: '0.4.0-rc.1', enabled: true, installed: true },
      { name: 'shipped-bundle', version: '1.0.0', enabled: true, installed: true, availability: 'installation' },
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
    { name: '@deepseek-ai/dsh-yuanshu-demo', version: '0.4.0-rc.1', description: '租户插件', enabled: true },
  ])
  expect(fetchMock).toHaveBeenCalledWith('/yuanshu-skills/builtin-plugins', expect.anything())
  expect(fetchMock).toHaveBeenCalledWith('/yuanshu-tenant/state', expect.anything())
  expect(listBundles).toHaveBeenCalledWith({})
  await plugin.dispose()
})
