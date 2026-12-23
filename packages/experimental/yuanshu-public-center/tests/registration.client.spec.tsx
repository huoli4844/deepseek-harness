// @vitest-environment jsdom
/** 公共中心注册回归：三个主面板、侧栏入口、工作台跳转、卸载释放与航宇租户隐藏。 */
import { Context } from '@deepseek-ai/cordis'
import { SlotRegistry } from '@deepseek-ai/dsh-client-ui-renderer/client'
import { createElement, type ComponentType } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, expect, it, vi } from 'vitest'
import type { MyWorkPanelId } from '../src/client/my-work-model.ts'

interface CapturedPanelProps {
  readonly onOpenWorkbench?: ((panelId: MyWorkPanelId) => boolean) | undefined
}

const captured = vi.hoisted(() => ({ myWorkProps: undefined as CapturedPanelProps | undefined }))

vi.mock('../src/client/MyWorkPanel.tsx', () => ({
  MyWorkPanel: (props: CapturedPanelProps) => {
    captured.myWorkProps = props
    return null
  },
}))

vi.mock('../src/client/OrganizationPanel.tsx', () => ({
  OrganizationPanel: () => null,
}))

vi.mock('../src/client/ProfilePanel.tsx', () => ({
  ProfilePanel: () => null,
}))

const fetchTodoSnapshot = vi.hoisted(() => vi.fn(async () => ({ owner: '100:52', data: [] })))

vi.mock('@deepseek-ai/dsh-yuanshu-platform-core/client', () => ({
  isHangyuTenant: () => localStorage.getItem('yuanshu-login-landing')?.endsWith(':yuanshu-hangyu') === true,
  fetchTodoSnapshot,
}))

import { apply, inject } from '../src/client/index.ts'

let root: Context | undefined

afterEach(async () => {
  captured.myWorkProps = undefined
  localStorage.clear()
  await root?.fiber.dispose()
  root = undefined
})

async function setup() {
  const context = new Context()
  root = context
  await context.plugin(SlotRegistry).await()
  const selectPanel = vi.fn()
  context.provide('layout', { selectPanel } as never)
  const set = vi.fn()
  context.provide('yuanshuAssistant', { reminders: { source: { set } } } as never)
  const slots = context.get('slots')!
  slots.register({
    name: 'root',
    inject: () => ({}),
    children: {
      main: { kind: 'keyed', scope: 'root' },
      'sidebar.panellist': { kind: 'list', scope: 'root' },
    },
  }, ({ renderSlot }) => { void renderSlot; return null })
  const plugin = context.plugin({ inject, apply })
  await plugin.await()
  return { context, slots, plugin, selectPanel, set }
}

it('注册我的工作、组织架构与个人中心入口，跳转失败返回 false，卸载时全部释放', async () => {
  const { slots, plugin, selectPanel, set } = await setup()
  expect(slots.entries('main').map(entry => entry.options.key)).toEqual([
    'yuanshu-my-work',
    'yuanshu-organization-center',
    'yuanshu-profile-center',
  ])
  const sidebars = slots.entries('sidebar.panellist')
  expect(sidebars.map(entry => entry.options.id)).toEqual([
    'yuanshu-my-work',
    'yuanshu-organization-center',
    'yuanshu-profile-center',
  ])
  expect(sidebars.map(entry => entry.options.order)).toEqual([13, 16, 26])
  expect(sidebars.map((entry) => {
    const label = entry.options.label
    return typeof label === 'function' ? label() : label
  })).toEqual(['我的工作', '组织架构', '个人中心'])

  const main = slots.entries('main')[0]
  if (main === undefined) throw new Error('我的工作主面板未注册')
  renderToStaticMarkup(createElement(main.component as ComponentType))

  expect(captured.myWorkProps?.onOpenWorkbench?.('yuanshu-finance-center')).toBe(true)
  expect(selectPanel).toHaveBeenCalledWith('yuanshu-finance-center')
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  selectPanel.mockImplementation(() => { throw new Error('panel not registered') })
  expect(captured.myWorkProps?.onOpenWorkbench?.('yuanshu-executive-center')).toBe(false)
  expect(warn).toHaveBeenCalled()
  warn.mockRestore()

  // 数字人待办提醒读取既有快照，点击后打开我的工作面板。
  selectPanel.mockImplementation(() => undefined)
  expect(set).toHaveBeenCalledTimes(1)
  const reminder = set.mock.calls[0]?.[0] as { read?: unknown; open?: () => void }
  expect(reminder.read).toBe(fetchTodoSnapshot)
  reminder.open?.()
  expect(selectPanel).toHaveBeenCalledWith('yuanshu-my-work')

  await plugin.dispose()
  expect(set).toHaveBeenLastCalledWith(undefined)
  expect(slots.entries('main')).toHaveLength(0)
  expect(slots.entries('sidebar.panellist')).toHaveLength(0)
})

it('航宇租户不注册公共中心任何入口', async () => {
  localStorage.setItem('yuanshu-active-tenant', '100')
  localStorage.setItem('yuanshu-login-landing', '100:yuanshu-hangyu')
  const { slots, plugin, set } = await setup()
  expect(slots.entries('main')).toHaveLength(0)
  expect(slots.entries('sidebar.panellist')).toHaveLength(0)
  expect(set).not.toHaveBeenCalled()
  await plugin.dispose()
})
