// @vitest-environment jsdom
/** 组织架构插件注册测试：主面板与侧栏入口注册、卸载释放。 */
import { Context } from '@deepseek-ai/cordis'
import { SlotRegistry } from '@deepseek-ai/dsh-client-ui-renderer/client'
import { afterEach, expect, it, vi } from 'vitest'

vi.mock('../src/client/OrganizationPanel.tsx', () => ({
  OrganizationPanel: () => null,
}))

import { apply, inject } from '../src/client/index.ts'

let root: Context | undefined

afterEach(async () => {
  await root?.fiber.dispose()
  root = undefined
})

async function setup() {
  const context = new Context()
  root = context
  await context.plugin(SlotRegistry).await()
  context.provide('layout', { selectPanel: vi.fn() } as never)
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
  return { slots, plugin }
}

it('注册组织架构主面板与侧栏入口，卸载时全部释放', async () => {
  const { slots, plugin } = await setup()
  expect(slots.entries('main').map(entry => entry.options.key)).toEqual(['yuanshu-organization-center'])
  const sidebars = slots.entries('sidebar.panellist')
  expect(sidebars.map(entry => entry.options.id)).toEqual(['yuanshu-organization-center'])
  expect(sidebars.map(entry => entry.options.order)).toEqual([16])
  expect(sidebars.map((entry) => {
    const label = entry.options.label
    return typeof label === 'function' ? label() : label
  })).toEqual(['组织架构'])
  await plugin.dispose()
  expect(slots.entries('main')).toHaveLength(0)
  expect(slots.entries('sidebar.panellist')).toHaveLength(0)
})
