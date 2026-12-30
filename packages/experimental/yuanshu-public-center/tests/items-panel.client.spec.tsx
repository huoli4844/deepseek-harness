// @vitest-environment jsdom
/** 待办汇总容器测试：所有插件来源完成前保持单一加载状态，避免半成品数据造成界面持续跳动。 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import type {
  MyWorkContributionData,
  MyWorkContributionEntry,
} from '@deepseek-ai/dsh-yuanshu-platform-core/client'

vi.mock('@deepseek-ai/dsh-yuanshu-platform-core/client', () => ({
  fetchTodos: async () => [],
  patchTodo: async () => undefined,
  deleteTodo: async () => true,
}))

import { MyWorkItemsPanel } from '../src/client/MyWorkItemsPanel.tsx'

afterEach(cleanup)

function deferred(): {
  readonly promise: Promise<MyWorkContributionData>
  readonly resolve: (value: MyWorkContributionData) => void
} {
  let resolve: (value: MyWorkContributionData) => void = () => {}
  const promise = new Promise<MyWorkContributionData>((done) => { resolve = done })
  return { promise, resolve }
}

function entry(
  id: string,
  title: string,
  load: (signal: AbortSignal) => Promise<MyWorkContributionData>,
): MyWorkContributionEntry {
  return {
    id,
    title,
    placement: 'main',
    order: 1,
    items: { panelId: `panel-${id}`, openLabel: `打开${title}`, load },
  }
}

it('所有插件来源完成前只显示加载状态，完成后一次性渲染稳定列表', async () => {
  const first = deferred()
  const second = deferred()
  const entries = [
    entry('procurement', '采购待办', () => first.promise),
    entry('quality', '质量待办', () => second.promise),
  ]
  render(<MyWorkItemsPanel contributions={entries} openPanel={() => true} />)
  expect(screen.getByRole('status').textContent).toContain('正在汇总各工作台待办')
  expect(screen.queryByRole('button', { name: '采购' })).toBeNull()

  await act(async () => {
    first.resolve({ state: 'ready', items: [{ id: 'order:1', title: 'PO-1', status: '待处理' }] })
    await Promise.resolve()
  })
  expect(screen.queryByText('PO-1')).toBeNull()
  expect(screen.queryByRole('button', { name: '全部事项 1' })).toBeNull()
  expect(screen.getByRole('status').textContent).toContain('正在汇总各工作台待办')

  await act(async () => {
    second.resolve({ state: 'ready', items: [{ id: 'inspection:1', title: 'QC-1', status: '待检验' }] })
    await new Promise(done => setTimeout(done, 0))
  })
  expect(screen.getAllByText('PO-1').length).toBeGreaterThan(0)
  expect(screen.getAllByText('QC-1').length).toBeGreaterThan(0)
  expect(screen.queryByRole('status')).toBeNull()
  expect(screen.getByRole('button', { name: '全部事项 2' })).toBeTruthy()
  expect(screen.getByRole('button', { name: '采购' })).toBeTruthy()
  expect(screen.getByRole('button', { name: '质量' })).toBeTruthy()
})

it('单个来源失败时仍等待其他来源，完成后一起展示并保留失败说明', async () => {
  const pending = deferred()
  const entries = [
    entry('procurement', '采购待办', () => Promise.reject(new Error('load failed'))),
    entry('quality', '质量待办', () => pending.promise),
  ]
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  render(<MyWorkItemsPanel contributions={entries} openPanel={() => true} />)
  expect(screen.getByRole('status').textContent).toContain('正在汇总各工作台待办')
  await act(async () => {
    pending.resolve({ state: 'ready', items: [{ id: 'inspection:1', title: 'QC-1', status: '待检验' }] })
    await new Promise(done => setTimeout(done, 0))
  })
  expect(screen.getAllByText('QC-1').length).toBeGreaterThan(0)
  expect(screen.getByText(/1 个插件来源未就绪/u)).toBeTruthy()
  expect(screen.getByRole('button', { name: '全部事项 1' })).toBeTruthy()
  expect(screen.getByRole('button', { name: '质量' })).toBeTruthy()
  warn.mockRestore()
})

it('点击刷新会重新等待全部来源并恢复稳定展示', async () => {
  let round = 0
  const entries = [entry('quality', '质量待办', async () => {
    round += 1
    return round === 1
      ? { state: 'ready', items: [{ id: 'inspection:1', title: 'QC-1', status: '待检验' }] }
      : { state: 'ready', items: [{ id: 'inspection:2', title: 'QC-2', status: '待检验' }] }
  })]
  render(<MyWorkItemsPanel contributions={entries} openPanel={() => true} />)
  expect((await screen.findAllByText('QC-1')).length).toBeGreaterThan(0)
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: '刷新' }))
    await new Promise(done => setTimeout(done, 0))
  })
  expect((await screen.findAllByText('QC-2')).length).toBeGreaterThan(0)
  expect(screen.queryByText('QC-1')).toBeNull()
})
