// @vitest-environment jsdom
/** 使用真实 OWL 投影验证模拟激活与筛选，再通过面板检查弹窗。 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
vi.mock('@deepseek-ai/dsh-yuanshu-platform-core/client', async () => ({
  ...(await import('../../yuanshu-platform-core/src/client/shared/locale-context.tsx')),
}))
import { ReferenceFrame } from '../src/client/ReferenceFrame.tsx'
import { ConversationBanner } from '../src/client/ConversationBanner.tsx'
import model from '../../yuanshu-doclib/src/client/ontology/default-model.json'
import { loadEnterpriseGraph } from '../src/client/ontology/source.ts'
import { activateFlowNodes, categories, defaultSeed, graphSpec, simulateActivation } from '../src/client/ontology/viewmodel.ts'
import { PanelLocale } from './locale.client.tsx'

vi.mock('@deepseek-ai/dsh-yuanshu-doclib/client', async () => {
  const { default: ontology } = await import('../../yuanshu-doclib/src/client/ontology/default-model.json')
  return {
    ontologyFlowCount: ontology.flows.length,
    ChartView: ({ spec, onDataClick }: { readonly spec: ReturnType<typeof graphSpec>; readonly onDataClick: (id: number) => void }) =>
      <button type="button" role="img" aria-label={spec.title} data-active={spec.nodes.some(node => node.active)}
        onClick={() => { onDataClick(0) }} />,
  }
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it('主对话保留输入框，按正式流程索引显示数量并独立打开无激活的图谱', async () => {
  const frame = (message: string) => <PanelLocale><ConversationBanner>
    <div data-conversation-scroll=""><p>{message}</p><textarea /></div>
  </ConversationBanner></PanelLocale>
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
  expect(filtered).toMatchObject({ showLabels: true, zoom: 2, mode: '3d', autoRotate: true })
})

it('对话文本命中企业本体节点时在三维图谱中高亮并显示对话命中', async () => {
  const graph = await loadEnterpriseGraph()
  const label = graph.nodes[defaultSeed(graph)]?.label ?? 'C3 制造过程'
  render(<PanelLocale><ReferenceFrame flowFilesEnabled={false} onFlowFilesChange={() => {}}
    turnMessages={[{ key: 'm1', seq: 1, role: 'user', turnStart: true, text: `请查看 ${label} 相关记录` }]} /></PanelLocale>)
  const frame = document.querySelector('iframe')
  act(() => {
    window.dispatchEvent(new MessageEvent('message', { source: frame?.contentWindow ?? null,
      data: { type: 'yuanshu-panel-navigate', target: 'ontology' } }))
  })
  expect(await screen.findByRole('dialog', { name: '实时本体 · 企业图谱' })).toBeTruthy()
  expect(await screen.findByText('对话命中')).toBeTruthy()
  const chart = await screen.findByRole('img', { name: '企业本体图谱' })
  expect(chart.getAttribute('data-active')).toBe('true')
})

it('把对话激活的流程节点并入企业图谱并保持高亮与连线', async () => {
  const graph = await loadEnterpriseGraph()
  const activated = activateFlowNodes(graph, ['入库单', 'C3 制造过程', '入库单'])
  expect(activated.labels).toEqual(['入库单', 'C3 制造过程'])
  expect(activated.graph.nodes).toHaveLength(graph.nodes.length + 1)
  const labels = Array.from(activated.ids).map(id => activated.graph.nodes[id]?.label)
  expect(labels).toContain('入库单')
  expect(labels).toContain('C3 制造过程')
  expect(activateFlowNodes(graph, []).graph).toBe(graph)
  const connected = activateFlowNodes(graph, ['入库单', '到货登记'], {
    nodes: ['入库单', '库存台账', '到货登记'],
    edges: [
      { source: '入库单', target: '库存台账' },
      { source: '库存台账', target: '到货登记' },
    ],
  })
  expect(connected.labels).toEqual(['入库单', '到货登记'])
  expect(connected.graph.nodes).toHaveLength(graph.nodes.length + 3)
  expect(connected.graph.edges).toHaveLength(graph.edges.length + 2)
  const added = connected.graph.edges.slice(graph.edges.length)
  expect(added.map(edge => [connected.graph.nodes[edge.source]?.label, connected.graph.nodes[edge.target]?.label]))
    .toEqual([['入库单', '库存台账'], ['库存台账', '到货登记']])
})

it('打开实时本体图谱时显示上一轮对话激活的本体流程节点与连线', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => ({
    ok: true, status: 200,
    json: async () => ({
      flows: [{
        title: '采购业务链路 - 主流程',
        nodes: [
          { id: '0', name: '采购订单', x: 0, y: 0 },
          { id: '1', name: '付款申请', x: 1, y: 0 },
        ],
        relations: [{ source: '0', target: '1', displayName: '生成付款申请' }],
      }],
    }),
  })))
  const openFlow = vi.fn()
  render(<PanelLocale><ReferenceFrame flowFilesEnabled={false} onFlowFilesChange={() => {}}
    onOpenOntologyFlow={openFlow}
    turnMessages={[{ key: 'm1', seq: 1, role: 'user', turnStart: true, text: '采购订单怎么生成付款申请' }]} /></PanelLocale>)
  const frame = document.querySelector('iframe')
  act(() => {
    window.dispatchEvent(new MessageEvent('message', { source: frame?.contentWindow ?? null,
      data: { type: 'yuanshu-panel-navigate', target: 'ontology' } }))
  })
  expect(await screen.findByRole('dialog', { name: '实时本体 · 企业图谱' })).toBeTruthy()
  expect(await screen.findByText('对话命中')).toBeTruthy()
  expect(screen.getByText('采购订单、付款申请')).toBeTruthy()
  expect(screen.getByText(/968 个节点/)).toBeTruthy()
  expect(screen.getByText(/3358 条关系/)).toBeTruthy()
  const chart = await screen.findByRole('img', { name: '企业本体图谱' })
  expect(chart.getAttribute('data-active')).toBe('true')
  act(() => {
    window.dispatchEvent(new MessageEvent('message', { source: frame?.contentWindow ?? null,
      data: { type: 'yuanshu-panel-sop-open', flowTitle: '采购业务链路 - 主流程', nodeName: '采购订单' } }))
  })
  expect(openFlow).toHaveBeenCalledWith('采购业务链路 - 主流程', '采购订单')
})

it('从隔离面板打开真实企业投影，不展示模拟激活，支持搜索无结果和关闭', async () => {
  render(<PanelLocale><ReferenceFrame flowFilesEnabled={false} onFlowFilesChange={() => {}} /></PanelLocale>)
  const frame = document.querySelector('iframe')
  act(() => {
    window.dispatchEvent(new MessageEvent('message', { source: frame?.contentWindow ?? null,
      data: { type: 'yuanshu-panel-navigate', target: 'ontology' } }))
  })
  expect(await screen.findByRole('dialog', { name: '实时本体 · 企业图谱' })).toBeTruthy()
  expect(await screen.findByText('制造企业运营系统本体模型包 v1.1.17')).toBeTruthy()
  expect(screen.queryByText('模拟激活')).toBeNull()
  expect(screen.getByRole('img', { name: '企业本体图谱' })).toBeTruthy()
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: '无匹配节点' } })
  expect(screen.getByRole('status').textContent).toBe('没有符合条件的节点')
  fireEvent.click(screen.getByRole('button', { name: '关闭企业本体图谱' }))
  expect(screen.queryByRole('dialog')).toBeNull()
})
