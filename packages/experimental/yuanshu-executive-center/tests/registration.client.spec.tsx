// @vitest-environment jsdom
/** 总经理工作台注册回归：主面板、侧栏入口、助手角色、工作台跳转与租户隐藏。 */
import { Context } from '@deepseek-ai/cordis'
import { SlotRegistry } from '@deepseek-ai/dsh-client-ui-renderer/client'
import { createElement, type ComponentType } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, expect, it, vi } from 'vitest'

interface CapturedPanelProps {
  readonly onAskAssistant?: ((prompt: string) => void) | undefined
  readonly onOpenWorkbench?: ((panelId: string) => boolean) | undefined
}

const captured = vi.hoisted(() => ({ props: undefined as CapturedPanelProps | undefined }))

vi.mock('../src/client/Panel.tsx', () => ({
  Panel: (props: CapturedPanelProps) => {
    captured.props = props
    return null
  },
}))

vi.mock('@deepseek-ai/dsh-yuanshu-platform-core/client', () => ({
  isHangyuTenant: () => localStorage.getItem('yuanshu-login-landing')?.endsWith(':yuanshu-hangyu') === true,
}))

import { apply, inject } from '../src/client/index.ts'

let root: Context | undefined

afterEach(async () => {
  captured.props = undefined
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
  return { context, slots, plugin, selectPanel }
}

it('注册主面板与侧栏入口，助手使用 executive 角色且跳转失败返回 false', async () => {
  const { context, slots, plugin, selectPanel } = await setup()
  expect(slots.entries('main').map(entry => entry.options.key)).toEqual(['yuanshu-executive-center'])
  const sidebar = slots.entries('sidebar.panellist')[0]
  expect(sidebar?.options.id).toBe('yuanshu-executive-center')
  expect(sidebar?.options.order).toBe(25)
  expect(sidebar?.options.group).toEqual({ id: 'yuanshu-business-center', label: '业务工作台' })
  const label = sidebar?.options.label
  expect(typeof label === 'function' ? label() : label).toBe('总经理工作台')

  const main = slots.entries('main')[0]
  if (!main) throw new Error('总经理主面板未注册')
  renderToStaticMarkup(createElement(main.component as ComponentType))

  expect(() => { captured.props?.onAskAssistant?.('测试问题') }).not.toThrow()
  const requests: { readonly prompt?: string; readonly role?: string }[] = []
  context.provide('yuanshuAssistant', {
    request: (prompt?: string, role?: string) => {
      requests.push({ ...(prompt === undefined ? {} : { prompt }), ...(role === undefined ? {} : { role }) })
    },
  } as never)
  captured.props?.onAskAssistant?.('汇总当前经营风险')
  expect(requests).toEqual([{ prompt: '汇总当前经营风险', role: 'executive' }])

  expect(captured.props?.onOpenWorkbench?.('yuanshu-finance-center')).toBe(true)
  expect(selectPanel).toHaveBeenCalledWith('yuanshu-finance-center')
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  selectPanel.mockImplementation(() => { throw new Error('panel not registered') })
  expect(captured.props?.onOpenWorkbench?.('yuanshu-human-center')).toBe(false)
  expect(warn).toHaveBeenCalled()
  warn.mockRestore()

  await plugin.dispose()
  expect(slots.entries('main')).toHaveLength(0)
  expect(slots.entries('sidebar.panellist')).toHaveLength(0)
})

it('航宇租户不注册总经理工作台入口', async () => {
  localStorage.setItem('yuanshu-login-landing', '100:yuanshu-hangyu')
  const { slots, plugin } = await setup()
  expect(slots.entries('main')).toHaveLength(0)
  expect(slots.entries('sidebar.panellist')).toHaveLength(0)
  await plugin.dispose()
})
