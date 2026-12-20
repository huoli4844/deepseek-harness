// @vitest-environment jsdom
/** 本体决策流程视图验证：解析宿主流程文件、投影业务流程图谱并支持搜索、切换与缩放。 */
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
vi.mock('@deepseek-ai/dsh-yuanshu-platform-core/client', async () => ({
  ...(await import('../../yuanshu-platform-core/src/client/shared/locale-context.tsx')),
}))
import { parseOntologyFlows } from '../src/client/ontology-flow/source.ts'
import {
  filterOntologyFlow, fitOntologyScale, ontologyFlowSpec, ontologyGraphSize, ontologyNodeIcon,
} from '../src/client/ontology-flow/viewmodel.ts'
import { OntologyFlowView } from '../src/client/ontology-flow/OntologyFlowView.tsx'
import { createTestLocale, PanelLocale } from './locale.client.tsx'

interface MockSpec {
  readonly title: string
  readonly nodes: readonly { readonly key: string; readonly selected: boolean; readonly icon?: string }[]
}

vi.mock('@deepseek-ai/dsh-yuanshu-doclib/client', () => ({
  ChartView: ({ spec, onDataClick, exportRequest }: {
    readonly spec: MockSpec
    readonly onDataClick?: (index: number) => void
    readonly exportRequest?: number
  }) => <button type="button" role="img" aria-label={spec.title}
    data-nodes={spec.nodes.length}
    data-export={String(exportRequest ?? 0)}
    data-selected={spec.nodes.filter(node => node.selected).map(node => node.key).join(',')}
    onClick={() => { onDataClick?.(0) }} />,
}))

class MockResizeObserver {
  observe(): void {}
  disconnect(): void {}
}

const payload = {
  flows: [
    {
      title: '采购业务链路 - 主流程',
      focusKey: '0',
      nodes: [
        { id: '0', name: '请购管理', subtitle: '共 50 条', caption: '提出需求', description: '明确需求', tables: ['pur_purchase_requisitions'], apiName: 'requisition', x: 0, y: 140 },
        { id: '1', name: '采购订单', total: 18, caption: '下达订单', description: '选定供应商', x: 372, y: 140 },
        { id: 2, name: '到货登记', subtitle: '共 6 条', apiName: 'delivery', x: 744, y: 308 },
        { id: 'bad', name: '', x: 10, y: 10 },
      ],
      relations: [
        { source: '0', target: '1', displayName: '下达订单' },
        { source: '0', target: 'missing', displayName: '无效关系' },
      ],
    },
    {
      title: '行政采购与日常事务 - 主流程',
      nodes: [{ id: '0', name: '行政采购订单', subtitle: '共 2 条', x: 0, y: 0 }],
      relations: [],
    },
    { title: '空流程', nodes: [], relations: [] },
  ],
}

afterEach(() => { cleanup(); vi.unstubAllGlobals() })

it('解析宿主流程响应并跳过损坏节点与无效关系', () => {
  const flows = parseOntologyFlows(payload)
  expect(flows.map(flow => flow.title)).toEqual(['采购业务链路 - 主流程', '行政采购与日常事务 - 主流程'])
  const purchase = flows[0]!
  expect(purchase.nodes).toHaveLength(3)
  expect(purchase.nodes[1]?.subtitle).toBe('共 18 条')
  expect(purchase.edges).toEqual([{ source: '0', target: '1', label: '下达订单' }])
  expect(() => parseOntologyFlows({ flows: 'bad' })).toThrow('本体流程响应格式无效')
})

it('把本体节点坐标与关系投影为共享业务流程图谱', () => {
  const flow = parseOntologyFlows(payload)[0]!
  const spec = ontologyFlowSpec(flow, '0')!
  expect(spec.kind).toBe('business-flow')
  expect(spec.zoom).toBe(1)
  expect(spec.render).toBe('svg')
  expect(spec.nodes[0]).toMatchObject({ key: '0', label: '请购管理', caption: '• 共 50 条', selected: true, x: 252, y: 88 })
  expect(spec.nodes[1]).toMatchObject({ key: '1', selected: false, x: 680, y: 88 })
  expect(spec.edges).toEqual([{
    key: '0-1-0', source: '0', target: '1', label: '下达订单', showLabel: true, highlight: true,
  }])
  expect(ontologyGraphSize(flow)).toEqual({ width: 1286, height: 369 })
  expect(ontologyNodeIcon(flow.nodes[0]!)).toBe('file-add')
  expect(ontologyNodeIcon(flow.nodes[2]!)).toBe('send')
})

it('按单据搜索筛选节点并计算自适应缩放', () => {
  const flow = parseOntologyFlows(payload)[0]!
  const matched = filterOntologyFlow(flow, '到货')
  expect(matched.nodes.map(node => node.name)).toEqual(['到货登记'])
  expect(matched.edges).toEqual([])
  expect(filterOntologyFlow(flow, '   ')).toBe(flow)
  expect(fitOntologyScale(0, 0, 1000, 800)).toBe(1)
  expect(fitOntologyScale(800, 600, 1000, 1000)).toBeCloseTo(0.564, 3)
})

it('加载流程后默认展示采购链路，支持文档头操作、切换与缩放', async () => {
  vi.stubGlobal('ResizeObserver', MockResizeObserver)
  const fetchMock = vi.fn(async () => ({ ok: true, status: 200, json: async () => payload }))
  vi.stubGlobal('fetch', fetchMock)
  render(<PanelLocale><OntologyFlowView /></PanelLocale>)
  expect(screen.getByRole('status').textContent).toBe('正在加载本体流程…')
  const chart = await screen.findByRole('img', { name: '采购业务链路 - 主流程' })
  expect(fetchMock).toHaveBeenCalledWith('/yuanshu-hangyu/ontology-flows', expect.objectContaining({ cache: 'no-store' }))
  expect(chart.getAttribute('data-selected')).toBe('0')
  expect(screen.getByText('3')).toBeTruthy()
  expect(screen.getByText('1')).toBeTruthy()
  expect(screen.getByRole<HTMLSelectElement>('combobox', { name: '选择本体流程' }).value).toBe('采购业务链路 - 主流程')
  fireEvent.click(screen.getByRole('button', { name: '放大' }))
  await waitFor(() => { expect(screen.getByRole<HTMLSelectElement>('combobox', { name: '显示大小' }).value).toBe('1.25') })
  fireEvent.click(screen.getByRole('button', { name: '自动排列' }))
  expect(screen.getByRole<HTMLSelectElement>('combobox', { name: '显示大小' }).value).toBe('fit')
  fireEvent.click(screen.getByRole('button', { name: '导出' }))
  expect(screen.getByRole('img', { name: '采购业务链路 - 主流程' }).getAttribute('data-export')).toBe('1')
  fireEvent.change(screen.getByRole('textbox', { name: '搜索并定位单据' }), { target: { value: '到货' } })
  expect(screen.getByRole('img', { name: '采购业务链路 - 主流程' }).getAttribute('data-nodes')).toBe('1')
  fireEvent.change(screen.getByRole('combobox', { name: '选择本体流程' }), { target: { value: '行政采购与日常事务 - 主流程' } })
  expect(await screen.findByRole('img', { name: '行政采购与日常事务 - 主流程' })).toBeTruthy()
  fireEvent.click(screen.getByRole('img', { name: '行政采购与日常事务 - 主流程' }))
  expect(screen.getByRole('img', { name: '行政采购与日常事务 - 主流程' }).getAttribute('data-selected')).toBe('0')
})

it('收到本体节点聚焦请求后切换流程并高亮节点，完成后确认请求', async () => {
  vi.stubGlobal('ResizeObserver', MockResizeObserver)
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, status: 200, json: async () => payload })))
  const complete = vi.fn()
  render(<PanelLocale><OntologyFlowView
    viewRequest={{ view: 'ontology-flow', focus: {
      kind: 'ontology-flow-node', flowTitle: '行政采购与日常事务 - 主流程', nodeId: '0', nodeName: '行政采购订单',
    } }}
    completeViewRequest={complete} /></PanelLocale>)
  const chart = await screen.findByRole('img', { name: '行政采购与日常事务 - 主流程' })
  expect(chart.getAttribute('data-selected')).toBe('0')
  expect(screen.getByRole<HTMLSelectElement>('combobox', { name: '选择本体流程' }).value).toBe('行政采购与日常事务 - 主流程')
  await waitFor(() => { expect(complete).toHaveBeenCalledTimes(1) })
})

function conversationHook(messages: readonly { readonly key: string; readonly seq: number; readonly role: 'user' | 'assistant'; readonly text: string }[]) {
  const nodes = messages.map(message => message.role === 'user'
    ? { key: message.key, anchorSeq: message.seq, kind: 'user', data: { content: [{ type: 'text', text: message.text }] } }
    : { key: message.key, anchorSeq: message.seq, kind: 'assistant-step', data: { blocks: [{ kind: 'text', text: message.text }] } })
  const chat = { order: nodes.map(node => node.key), nodes: { values: () => nodes } }
  return ((selector: (snapshot: { readonly views: { get: () => unknown } }) => unknown) =>
    selector({ views: { get: () => chat } })) as never
}

it('按当前轮次累计高亮对话命中的节点，新一轮对话开始后清除旧命中', async () => {
  vi.stubGlobal('ResizeObserver', MockResizeObserver)
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, status: 200, json: async () => payload })))
  const first = [{ key: 'm1', seq: 1, role: 'user' as const, text: '请购管理怎么处理' }]
  const view = render(<PanelLocale><OntologyFlowView useConversation={conversationHook(first)} /></PanelLocale>)
  expect((await screen.findByRole('img', { name: '采购业务链路 - 主流程' })).getAttribute('data-selected')).toBe('0')
  view.rerender(<PanelLocale><OntologyFlowView useConversation={conversationHook([
    ...first, { key: 'm2', seq: 2, role: 'assistant' as const, text: '请购管理之后进行到货登记' },
  ])} /></PanelLocale>)
  await waitFor(() => {
    expect(screen.getByRole('img', { name: '采购业务链路 - 主流程' }).getAttribute('data-selected')).toBe('0,2')
  })
  view.rerender(<PanelLocale><OntologyFlowView useConversation={conversationHook([
    ...first,
    { key: 'm2', seq: 2, role: 'assistant' as const, text: '请购管理之后进行到货登记' },
    { key: 'm3', seq: 3, role: 'user' as const, text: '只讨论采购订单' },
  ])} /></PanelLocale>)
  await waitFor(() => {
    expect(screen.getByRole('img', { name: '采购业务链路 - 主流程' }).getAttribute('data-selected')).toBe('0,1')
  })
})

it('加载失败显示错误并支持重新加载', async () => {
  vi.stubGlobal('ResizeObserver', MockResizeObserver)
  const fetchMock = vi.fn()
    .mockResolvedValueOnce({ ok: false, status: 401, json: async () => ({}) })
    .mockResolvedValueOnce({ ok: true, status: 200, json: async () => payload })
  vi.stubGlobal('fetch', fetchMock)
  render(<PanelLocale><OntologyFlowView /></PanelLocale>)
  expect(await screen.findByText('请先登录后查看本体流程')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '重新加载' }))
  expect(await screen.findByRole('img', { name: '采购业务链路 - 主流程' })).toBeTruthy()
})

it('语言切换后工具栏、提示和错误信息立即切换为英文', async () => {
  vi.stubGlobal('ResizeObserver', MockResizeObserver)
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, status: 200, json: async () => payload })))
  const locale = createTestLocale('zh')
  render(<PanelLocale locale={locale}><OntologyFlowView /></PanelLocale>)
  await screen.findByRole('img', { name: '采购业务链路 - 主流程' })
  expect(screen.getByRole('combobox', { name: '选择本体流程' })).toBeTruthy()
  act(() => { locale.setActive('en') })
  expect(await screen.findByRole('combobox', { name: 'Select ontology flow' })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Auto arrange' })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Export' })).toBeTruthy()
  expect(screen.getByRole('textbox', { name: 'Search and locate documents' })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Fullscreen' })).toBeTruthy()
})

it('工具栏证据链按钮打开当前轮次真实轨迹弹窗', async () => {
  vi.stubGlobal('ResizeObserver', MockResizeObserver)
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, status: 200, json: async () => payload })))
  const useTrajectory = (<Selected,>(selector: (value: {
    readonly eventNodes: readonly unknown[]
    readonly runningCalls: readonly unknown[]
  }) => Selected): Selected => selector({
    eventNodes: [
      { kind: 'user', seq: 1, content: [] },
      {
        kind: 'tool-result', seq: 2, callId: 'c1', name: 'yuanshu_flow_guide', callTime: 1, time: 2,
        isError: false, args: {}, content: [{ type: 'text', text: '{"title":"采购业务链路","nodes":[{"key":"0","label":"请购管理"}]}' }],
        call: { name: 'yuanshu_flow_guide', argsRaw: '{"mode":"flow","flow_key":"purchase"}' },
      },
    ],
    runningCalls: [],
  })) as never
  render(<PanelLocale><OntologyFlowView useTrajectory={useTrajectory} /></PanelLocale>)
  await screen.findByRole('img', { name: '采购业务链路 - 主流程' })
  fireEvent.click(screen.getByRole('button', { name: '证据链' }))
  expect(screen.getByRole('dialog', { name: '证据链' })).toBeTruthy()
  expect(screen.getByText('采购业务链路')).toBeTruthy()
  expect(screen.getByText('请购管理')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '关闭证据链' }))
  expect(screen.queryByRole('dialog', { name: '证据链' })).toBeNull()
})
