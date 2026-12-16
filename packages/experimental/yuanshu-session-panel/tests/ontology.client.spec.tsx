// @vitest-environment jsdom
/** 使用真实 OWL 投影验证模拟激活与筛选，再通过面板检查弹窗。 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { ReferenceFrame } from '../src/client/ReferenceFrame.tsx'
import { ConversationBanner } from '../src/client/ConversationBanner.tsx'
import model from '../../yuanshu-doclib/src/client/ontology/default-model.json'
import { loadEnterpriseGraph } from '../src/client/ontology/source.ts'
import { categories, defaultSeed, graphSpec, simulateActivation } from '../src/client/ontology/viewmodel.ts'

vi.mock('@deepseek-ai/dsh-yuanshu-doclib/client', async () => {
  const { default: ontology } = await import('../../yuanshu-doclib/src/client/ontology/default-model.json')
  return {
    ontologyFlowCount: ontology.flows.length,
    ChartView: ({ spec, onDataClick }: { readonly spec: ReturnType<typeof graphSpec>; readonly onDataClick: (id: number) => void }) =>
      <button type="button" role="img" aria-label={spec.title} data-active={spec.nodes.some(node => node.active)}
        onClick={() => { onDataClick(0) }} />,
  }
})

afterEach(cleanup)

it('主对话保留输入框，按正式流程索引显示数量并独立打开无激活的图谱', async () => {
  const frame = (message: string) => <ConversationBanner>
    <div data-conversation-scroll=""><p>{message}</p><textarea /></div>
  </ConversationBanner>
  const view = render(frame(''))
  const banner = screen.getByRole('region', { name: '工业大脑信息' })
  expect(banner.textContent).not.toMatch(/垂直模型 v3|快照/u)
  const input = screen.getByRole('textbox')
  expect(banner.nextElementSibling?.hasAttribute('data-conversation-scroll')).toBe(true)
  view.rerender(frame('查看本周产量'))
  expect(screen.getByText('元枢工业 AI 大脑').closest('section')).toBe(banner)
  expect(screen.getByRole('textbox')).toBe(input)
  fireEvent.click(screen.getByRole('button', { name: `本体 ${model.flows.length} 流程` }))
  const chart = await screen.findByRole('img', { name: '企业本体图谱' })
  expect(chart.getAttribute('data-active')).toBe('false')
  fireEvent.click(chart)
  expect(screen.queryByText(/激活/u)).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: '关闭企业本体图谱' }))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(screen.getByText('查看本周产量')).toBeTruthy()
})

it('制造过程和直接业务邻居高亮，类别与名称筛选只保留可见节点及关系', async () => {
  const graph = await loadEnterpriseGraph()
  const seed = defaultSeed(graph)
  expect(graph.nodes[seed]?.label).toBe('C3 制造过程')
  const active = simulateActivation(graph, seed)
  const full = graphSpec(graph, active, new Set(categories.map(item => item.key)), '', false, 1)
  expect(full.nodes).toHaveLength(graph.nodes.length)
  expect(full.edges).toHaveLength(graph.edges.length)
  expect(full.nodes.filter(node => node.active).length).toBeGreaterThan(1)
  expect(full.edges.filter(edge => edge.active).length).toBeGreaterThan(0)
  const filtered = graphSpec(graph, active, new Set(['process']), '  C3 制造过程 ', true, 2)
  expect(filtered.nodes).toEqual([expect.objectContaining({ id: seed, active: true })])
  expect(filtered.edges).toEqual([])
  expect(filtered).toMatchObject({ showLabels: true, zoom: 2 })
})

it('从隔离面板打开真实企业投影，显示模拟状态，支持搜索无结果和关闭', async () => {
  render(<ReferenceFrame flowFilesEnabled={false} onFlowFilesToggle={() => {}} />)
  const frame = document.querySelector('iframe')
  act(() => {
    window.dispatchEvent(new MessageEvent('message', { source: frame?.contentWindow ?? null,
      data: { type: 'yuanshu-panel-navigate', target: 'ontology' } }))
  })
  expect(await screen.findByRole('dialog', { name: '实时本体 · 企业图谱' })).toBeTruthy()
  expect(await screen.findByText('制造企业运营系统本体模型包 v1.1.17')).toBeTruthy()
  expect(screen.getByText('模拟激活')).toBeTruthy()
  expect(screen.getByRole('img', { name: '企业本体图谱' })).toBeTruthy()
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: '无匹配节点' } })
  expect(screen.getByRole('status').textContent).toBe('没有符合条件的节点')
  fireEvent.click(screen.getByRole('button', { name: '关闭企业本体图谱' }))
  expect(screen.queryByRole('dialog')).toBeNull()
})
