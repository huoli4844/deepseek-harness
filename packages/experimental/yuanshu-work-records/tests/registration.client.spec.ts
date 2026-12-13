// @vitest-environment jsdom
/** 独立插件注册回归：验证入口、同步唯一归属及卸载释放，不连接企业服务。 */
import { Context } from '@deepseek-ai/cordis'
import { afterEach, expect, it, vi } from 'vitest'
import { SlotRegistry } from '@deepseek-ai/dsh-client-ui-renderer/client'
import { LocaleRuntime } from '@deepseek-ai/dsh-client-locale/client'
vi.mock('@deepseek-ai/dsh-yuanshu-platform-core/client', () => ({
  isHangyuTenant: () => localStorage.getItem('yuanshu-active-tenant') !== null
    && localStorage.getItem('yuanshu-login-landing') === `${localStorage.getItem('yuanshu-active-tenant')}:yuanshu-hangyu`,
}))
import { apply, inject } from '../src/client/index.ts'
afterEach(() => { localStorage.clear() })

vi.mock('../src/client/Panel.tsx', () => ({ Panel: () => null }))

it('没有工作台服务时注册独立业务入口，卸载后清理页面、入口', async () => {
  const parent = new Context()
  let child: Context | undefined
  const owner = parent.plugin((ctx: Context) => { child = ctx })
  await owner.await()
  if (!child) throw new Error('测试上下文未就绪')
  const root = child
  try {
    await root.plugin(SlotRegistry).await()
    root.provide('locale', new LocaleRuntime(root))
    root.provide('layout', {} as never)
    root.provide('sessions', {} as never)
    root.provide('workspaces', {} as never)
    root.provide('remote', {} as never)
    root.provide('remote.workspaceFiles', {} as never)
    root.provide('remote.desktopFiles', {} as never)
    const slots = root.get('slots')!
    slots.register({ name: 'root', inject: () => ({}), children: {
      main: { kind: 'keyed', scope: 'root' },
      'sidebar.panellist': { kind: 'list', scope: 'root' },
      'shell.overlay': { kind: 'list', scope: 'root' },
    } }, ({ renderSlot }) => { void renderSlot; return null })
    const plugin = root.plugin({ inject, apply })
    await plugin.await()
    expect(slots.entries('main').map(entry => entry.options.key)).toEqual(['yuanshu-work-records'])
    expect(slots.entries('sidebar.panellist').map(entry => entry.options.id)).toEqual(['yuanshu-work-records'])
    expect(slots.entries('shell.overlay')).toHaveLength(0)
    await plugin.dispose()
    expect(slots.entries('main')).toHaveLength(0)
    expect(slots.entries('sidebar.panellist')).toHaveLength(0)
    expect(slots.entries('shell.overlay')).toHaveLength(0)
  } finally { await owner.dispose() }
})


it('航宇智造租户不注册工作记录页面和菜单', async () => {
  localStorage.setItem('yuanshu-active-tenant', '12')
  localStorage.setItem('yuanshu-login-landing', '12:yuanshu-hangyu')
  const parent = new Context()
  let child: Context | undefined
  const owner = parent.plugin((ctx: Context) => { child = ctx })
  await owner.await()
  if (!child) throw new Error('测试上下文未就绪')
  const root = child
  try {
    await root.plugin(SlotRegistry).await()
    root.provide('locale', new LocaleRuntime(root))
    root.provide('layout', {} as never)
    const slots = root.get('slots')!
    slots.register({ name: 'root', inject: () => ({}), children: {
      main: { kind: 'keyed', scope: 'root' }, 'sidebar.panellist': { kind: 'list', scope: 'root' },
    } }, ({ renderSlot }) => { void renderSlot; return null })
    const plugin = root.plugin({ inject, apply })
    await plugin.await()
    expect(slots.entries('main')).toHaveLength(0)
    expect(slots.entries('sidebar.panellist')).toHaveLength(0)
    await plugin.dispose()
  } finally { await owner.dispose() }
})
