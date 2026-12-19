// @vitest-environment jsdom
/** 任务与待办插件注册回归：主面板、侧栏入口、数字人提醒接线与租户隐藏。 */
import { Context } from '@deepseek-ai/cordis'
import { SlotRegistry } from '@deepseek-ai/dsh-client-ui-renderer/client'
import { afterEach, expect, it, vi } from 'vitest'

const fetchTodoSnapshot = vi.hoisted(() => vi.fn(async () => ({ owner: '7', data: [] })))

vi.mock('@deepseek-ai/dsh-yuanshu-platform-core/client', () => ({
  isHangyuTenant: () => localStorage.getItem('yuanshu-active-tenant') !== null
    && localStorage.getItem('yuanshu-login-landing') === `${localStorage.getItem('yuanshu-active-tenant')}:yuanshu-hangyu`,
  fetchTodoSnapshot,
}))

vi.mock('../src/client/panel.tsx', () => ({ Panel: () => null }))

import { apply, inject } from '../src/client/index.ts'

interface ReminderSource {
  readonly read?: unknown
  readonly open?: () => void
}

let root: Context | undefined

afterEach(async () => {
  localStorage.clear()
  await root?.fiber.dispose()
  root = undefined
  vi.clearAllMocks()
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
  return { slots, plugin, selectPanel, set }
}

it('注册主面板与「任务与待办」侧栏入口，并保持数字人提醒读取与打开面板接线', async () => {
  const { slots, plugin, selectPanel, set } = await setup()
  expect(slots.entries('main').map(entry => entry.options.key)).toEqual(['yuanshu-my-tasks'])
  const sidebar = slots.entries('sidebar.panellist')[0]
  expect(sidebar?.options.id).toBe('yuanshu-my-tasks')
  expect(sidebar?.options.order).toBe(15)
  const label = sidebar?.options.label
  expect(typeof label === 'function' ? label() : label).toBe('任务与待办')

  expect(set).toHaveBeenCalledTimes(1)
  const source = set.mock.calls[0]?.[0] as ReminderSource | undefined
  expect(source?.read).toBe(fetchTodoSnapshot)
  source?.open?.()
  expect(selectPanel).toHaveBeenCalledWith('yuanshu-my-tasks')

  await plugin.dispose()
  expect(set).toHaveBeenLastCalledWith(undefined)
  expect(slots.entries('main')).toHaveLength(0)
  expect(slots.entries('sidebar.panellist')).toHaveLength(0)
})

it('航宇租户不注册任务与待办面板和提醒接线', async () => {
  localStorage.setItem('yuanshu-active-tenant', '12')
  localStorage.setItem('yuanshu-login-landing', '12:yuanshu-hangyu')
  const { slots, plugin, set } = await setup()
  expect(slots.entries('main')).toHaveLength(0)
  expect(slots.entries('sidebar.panellist')).toHaveLength(0)
  expect(set).not.toHaveBeenCalled()
  await plugin.dispose()
})
