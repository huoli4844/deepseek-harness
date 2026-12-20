// @vitest-environment jsdom
/** 智能运营监控：验证视图模型口径、联动选择与三栏页面渲染。 */

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
vi.mock('@deepseek-ai/dsh-yuanshu-platform-core/client', async () => ({
  ...(await import('../../yuanshu-platform-core/src/client/shared/locale-context.tsx')),
}))
import { MonitorCenter } from '../src/client/monitor-center/MonitorCenter.tsx'
import { loadMonitorSnapshot } from '../src/client/monitor-center/source.ts'
import { buildMonitorViewModel } from '../src/client/monitor-center/viewmodel.ts'
import type { MonitorViewState } from '../src/client/monitor-center/model.ts'
import { TestLocaleScope } from './locale-scope.tsx'

afterEach(cleanup)

const BASE_STATE: MonitorViewState = {
  viewMode: 'current',
  selection: { kind: 'order', id: 'hy-025' },
  query: '',
  messageScope: 'action',
}

it('默认聚焦风险订单并聚合指标、异常与待办', async () => {
  const snapshot = await loadMonitorSnapshot()
  const model = buildMonitorViewModel(snapshot, BASE_STATE)
  expect(model.kpis.find(item => item.id === 'risk')?.value).toBe('1')
  expect(model.kpis.find(item => item.id === 'exceptions')?.value).toBe('2')
  expect(model.kpis.find(item => item.id === 'pending')?.value).toBe('3')
  expect(model.orders.map(row => row.code)).toEqual(['HY-025', 'HY-018', 'YD-026'])
  expect(model.flow?.stages.map(stage => stage.label)).toEqual(['排单', '物料', '生产', '质检', '交付'])
  expect(model.flow?.stages[2]?.nodes.map(node => node.label)).toContain('热处理')
  expect(model.exceptions.map(item => item.nodeId)).toEqual(['hy025-heat', 'yd026-mat'])
  expect(model.messages).toHaveLength(3)
  expect(model.messageCounts).toEqual({ action: 3, all: 5 })
})

it('按搜索词过滤订单与消息，并支持全景、异常和节点选择', async () => {
  const snapshot = await loadMonitorSnapshot()
  const queryModel = buildMonitorViewModel(snapshot, { ...BASE_STATE, query: 'hy-018' })
  expect(queryModel.orders.map(row => row.id)).toEqual(['hy-018'])
  expect(queryModel.messages.map(message => message.id)).toEqual(['msg-3'])

  const overview = buildMonitorViewModel(snapshot, { ...BASE_STATE, viewMode: 'overview' })
  expect(overview.lanes).toHaveLength(3)
  expect(overview.flow).toBeUndefined()

  const node = buildMonitorViewModel(snapshot, {
    ...BASE_STATE,
    viewMode: 'exceptions',
    selection: { kind: 'node', id: 'hy025-heat' },
  })
  expect(node.detail.kind).toBe('node')
  expect(node.detail.title).toBe('热处理')
  expect(node.detail.subtitle).toContain('HY-025')
})

it('渲染三栏页面并联动订单、异常节点和视图切换', async () => {
  render(<TestLocaleScope><MonitorCenter /></TestLocaleScope>)
  expect(await screen.findByRole('region', { name: '今日运营概览' })).toBeDefined()
  expect(screen.getByRole('region', { name: '监控队列' })).toBeDefined()
  expect(screen.getByRole('heading', { name: 'HY-025 · 新能源壳体协同订单' })).toBeDefined()
  expect(screen.getAllByText('待处理')).toHaveLength(3)

  fireEvent.click(screen.getByRole('button', { name: /HY-018.*精密支承组件/u }))
  expect(screen.getByRole('heading', { name: 'HY-018 · 精密支承组件' })).toBeDefined()

  const board = screen.getByRole('region', { name: '运营态势' })
  fireEvent.click(within(board).getByRole('button', { name: /仅异常/u }))
  expect(within(board).getByRole('button', { name: /HY-025 · 热处理/u })).toBeDefined()
  expect(within(board).getByRole('button', { name: /YD-026 · 物料齐套/u })).toBeDefined()

  fireEvent.click(within(board).getByRole('button', { name: /全景/u }))
  expect(within(board).getByRole('button', { name: /HY-025.*新能源壳体协同订单/u })).toBeDefined()
  expect(within(board).getByRole('button', { name: /YD-026.*发动机支架模拟订单/u })).toBeDefined()
})
