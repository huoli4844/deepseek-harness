/** 真实 Loader 组合：注册右栏页，验证默认展开、切换及卸载释放，不启动后台。 */
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { Context } from '@deepseek-ai/cordis'
import Include from '@deepseek-ai/cordis-plugin-include'
import Loader from '@deepseek-ai/cordis-plugin-loader'
import { SlotRegistry } from '@deepseek-ai/dsh-client-ui-renderer/client'
import { SidebarRightTabRegistry } from '@deepseek-ai/dsh-client-ui-sidebar-right/src/client/tab-registry.ts'
import { createSnapshotStore } from '@deepseek-ai/dsh-client-store'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { PanelInfo } from '@deepseek-ai/dsh-client-ui-layout/client'
import { afterEach, expect, it, vi } from 'vitest'
const tenant = vi.hoisted(() => ({ isHangyu: false }))
vi.mock('@deepseek-ai/dsh-yuanshu-platform-core/client', () => ({
  isHangyuTenant: () => tenant.isHangyu,
  createLocaleScope: () => ({
    Provider: ({ children }: { readonly children?: unknown }) => children,
    t: (key: string) => key,
    active: () => 'zh',
  }),
  useLocaleText: () => (key: string) => key,
}))
vi.mock('../src/client/Container.tsx', () => ({ Container: () => null }))
vi.mock('../src/client/ConversationBanner.tsx', () => ({ ConversationBanner: () => null }))
vi.mock('../src/client/ontology-flow/OntologyFlowView.tsx', () => ({ OntologyFlowView: () => null }))
import { apply, inject } from '../src/client/index.ts'
import { sessionId, childId } from './fixture.client.ts'
let directory: string | undefined
let context: Context | undefined
afterEach(async () => {
  await context?.fiber.dispose()
  context = undefined
  tenant.isHangyu = false
  if (directory) await rm(directory, { recursive: true, force: true })
  directory = undefined
  vi.unstubAllGlobals()
})
it('只注册原生右栏，宽屏对话视图默认展示运行面板，卸载移除页签和监听', async () => {
  tenant.isHangyu = true
  directory = await mkdtemp(join(tmpdir(), 'yuanshu-session-panel-'))
  await writeFile(join(directory, 'cordis.yml'), "- name: '@deepseek-ai/dsh-yuanshu-session-panel'\n")
  vi.stubGlobal('window', { matchMedia: () => ({ matches: true }) })
  const ctx = new Context()
  context = ctx
  ctx.baseUrl = `${pathToFileURL(directory).href}/`
  await ctx.plugin(SlotRegistry)
  const slots = ctx.get('slots')!
  slots.register({ name: 'root', inject: () => ({}), children: {
    'sidebar.right.pane.tab': { kind: 'keyed', scope: 'session',
      inject: { hooks: { tabInfo: () => () => { throw new Error('注册测试不渲染标签正文') } } } },
    'sidebar.right.pane.tab.title': { kind: 'keyed', scope: 'session',
      inject: { hooks: { tabInfo: () => () => { throw new Error('注册测试不渲染标签标题') } } } },
    'sidebar.panellist': { kind: 'list', scope: 'root' },
    'conversation.hero.frame': { kind: 'hoc', scope: 'root' },
    'conversation.view': { kind: 'list', scope: 'session' },
    'conversation.input.dock': { kind: 'list', scope: 'session' },
  } }, ({ renderSlot }) => { void renderSlot; return null })
  const registry = new SidebarRightTabRegistry(ctx)
  ctx.provide('sidebarRightTabs', registry)
  const locale = {
    getSnapshot: () => ({ active: 'zh', locales: [], revision: 0 }),
    subscribe: () => () => {},
    bind: () => (key: string) => key,
    register: vi.fn((_namespace: string, _dicts: unknown) => () => {}),
  }
  ctx.provide('locale', locale as never)
  const mounted = createSnapshotStore<SessionId | undefined>(undefined)
  const panelInfo = createSnapshotStore<PanelInfo>({ activePanelId: null })
  const openTabIn = vi.fn()
  ctx.provide('sessions', {} as never)
  ctx.provide('sidebarRight', { mounted, tabsIn: () => [], isExpanded: () => false, openTabIn } as never)
  ctx.provide('layout', { panelInfo } as never)
  const registerView = vi.fn(() => () => {})
  const activate = vi.fn()
  ctx.provide('uiConversation', {
    views: { register: registerView },
    binding: () => ({ activate }),
    requestViewOpen: vi.fn(() => true),
  } as never)
  await ctx.plugin(Loader)
  ctx.loader.builtins.include = Include
  ctx.loader.internal = { version: 'v2', async import() { return { name: 'yuanshu-session-panel', inject, apply } } } as never
  await ctx.loader.create({ name: 'cordis:include', config: { path: pathToFileURL(join(directory, 'cordis.yml')).href } })
  await ctx.loader.await()
  expect(slots.entries('sidebar.panellist')).toHaveLength(0)
  expect(slots.entries('sidebar.right.pane.tab')).toHaveLength(1)
  expect(slots.entries('sidebar.right.pane.tab.title')).toHaveLength(1)
  expect(locale.register.mock.calls.some(call => call[0] === 'yuanshu.sessionPanel')).toBe(true)
  expect(slots.entries('conversation.hero.frame')).toHaveLength(1)
  expect(slots.entries('conversation.view')).toHaveLength(1)
  expect(slots.entries('conversation.view')[0]?.options.id).toBe('ontology-flow')
  expect(slots.entries('conversation.view')[0]?.options.order).toBe(35)
  expect(slots.entries('conversation.input.dock')).toHaveLength(1)
  expect(registerView).toHaveBeenCalledTimes(1)
  expect(registry.entries()[0]?.fixedWidth).toBe(355)
  mounted.set(sessionId)
  expect(openTabIn).toHaveBeenCalledWith(sessionId, 'yuanshu-session-panel')
  mounted.set(undefined)
  mounted.set(sessionId)
  expect(openTabIn).toHaveBeenCalledTimes(2)
  mounted.set(childId)
  expect(openTabIn).toHaveBeenCalledTimes(3)
  // 右栏收起等布局更新不应重新展开运行面板。
  panelInfo.set({ activePanelId: null })
  expect(openTabIn).toHaveBeenCalledTimes(3)
  // 从其他主面板回到对话视图时恢复默认展示。
  panelInfo.set({ activePanelId: 'yuanshu-hangyu-delivery' as never })
  panelInfo.set({ activePanelId: null })
  expect(openTabIn).toHaveBeenCalledTimes(4)
  expect(openTabIn).toHaveBeenLastCalledWith(childId, 'yuanshu-session-panel')
  const entry = [...ctx.loader.entries()].find(row => row.options.name === '@deepseek-ai/dsh-yuanshu-session-panel')
  if (!entry?.fiber) throw new Error('运行面板未装配')
  await entry.fiber.dispose()
  expect(slots.entries('sidebar.right.pane.tab')).toHaveLength(0)
  expect(slots.entries('sidebar.right.pane.tab.title')).toHaveLength(0)
  expect(slots.entries('conversation.hero.frame')).toHaveLength(0)
  expect(slots.entries('conversation.view')).toHaveLength(0)
  expect(slots.entries('conversation.input.dock')).toHaveLength(0)
  expect(registry.entries()).toHaveLength(0)
  mounted.set(undefined)
  mounted.set(sessionId)
  expect(openTabIn).toHaveBeenCalledTimes(4)
})

it('非航宇租户不注册运行面板', () => {
  tenant.isHangyu = false
  expect(() => { apply({} as Context) }).not.toThrow()
})
