// @vitest-environment jsdom
/** 岗位业务流程视图回归：固定流程标识直接加载图谱与节点数量，并按岗位展示说明。 */
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
interface ChartSpecStub {
  readonly title: string
  readonly render?: string
  readonly nodes?: readonly {
    readonly caption?: string
    readonly selected?: boolean
  }[]
  readonly edges?: readonly {
    readonly showLabel?: boolean
    readonly highlight?: boolean
  }[]
}

vi.mock('../src/client/charts/ChartView.tsx', () => ({
  ChartView: ({ spec }: { readonly spec: ChartSpecStub }) => <div role="img" aria-label={spec.title}
    data-render={spec.render ?? ''}
    data-captions={spec.nodes?.map(node => node.caption ?? '').join('|') ?? ''}
    data-selected={spec.nodes?.map(node => String(node.selected === true)).join('|') ?? ''}
    data-labels={spec.edges?.map(edge => String(edge.showLabel === true)).join('|') ?? ''}
    data-highlights={spec.edges?.map(edge => String(edge.highlight === true)).join('|') ?? ''} />,
}))
import { BusinessFlowScreen } from '../src/client/business-flow/BusinessFlowScreen.tsx'
import { RoleBusinessFlow } from '../src/client/business-flow/RoleBusinessFlow.tsx'
import { ROLE_BUSINESS_FLOWS } from '../src/client/business-flow/role-flows.ts'
import { recordRefreshedAccess } from '../src/client/access-identity.ts'

const catalog = {
  key: 'procurement', revision: 1, title: '采购业务链路',
  nodes: [
    { key: 'requisition', label: '请购管理', caption: '办理请购', icon: 'file-add' },
    { key: 'order', label: '采购订单', caption: '办理订单', icon: 'file-text' },
    { key: 'stock', label: '库存台账', caption: '查看库存', icon: 'database' },
  ],
  groups: [{ key: 'main', label: '主流程', nodes: ['requisition', 'order', 'stock'],
    edges: [
      { key: 'submit', source: 'requisition', target: 'order', label: '下达订单' },
      { key: 'receive', source: 'order', target: 'stock', label: '确认入库' },
      { key: 'direct', source: 'requisition', target: 'stock', label: '直送入库' },
    ] }],
}

function seedSession(): void {
  localStorage.setItem('workbench-client-token', 'token')
  localStorage.setItem('yuanshu-active-tenant', 'shaoshi')
}

function flowResponse(input: string): Response | undefined {
  if (input === '/yuanshu-workbench/business-flows/procurement') {
    return Response.json({ code: 200, data: { catalog } })
  }
  if (input === '/yuanshu-workbench/business-flows/procurement/counts') {
    return Response.json({ code: 200, data: {
      flowKey: 'procurement', revision: 1, nodeTotals: { requisition: 3, order: 5, stock: 11 },
    } })
  }
  return undefined
}

function stubFlowFetch() {
  const fetcher = vi.fn(async (input: string) => flowResponse(input)
    ?? Response.json({ code: 404, message: 'not found' }, { status: 404 }))
  vi.stubGlobal('fetch', fetcher)
  return fetcher
}

afterEach(() => { cleanup(); localStorage.clear(); vi.unstubAllGlobals() })

it('固定流程标识时直接读取流程详情与节点数量，并默认选中首个节点展示全部标签', async () => {
  seedSession()
  const fetcher = stubFlowFetch()
  render(<BusinessFlowScreen flowKey="procurement" />)
  const graph = await screen.findByRole('img', { name: '采购业务链路' })
  expect(graph.getAttribute('data-render')).toBe('svg')
  expect(graph.getAttribute('data-captions')).toBe('• 共 3 条|• 共 5 条|• 共 11 条')
  expect(graph.getAttribute('data-selected')).toBe('true|false|false')
  expect(graph.getAttribute('data-labels')).toBe('true|true|true')
  expect(graph.getAttribute('data-highlights')).toBe('true|false|true')
  expect(fetcher.mock.calls.map(call => call[0])).toEqual([
    '/yuanshu-workbench/business-flows/procurement',
    '/yuanshu-workbench/business-flows/procurement/counts',
  ])
})

it('节点数量读取失败时保留流程图谱与原始节点说明', async () => {
  seedSession()
  const fetcher = vi.fn(async (input: string) => input.includes('/counts')
    ? Response.json({ code: 403, message: 'forbidden' }, { status: 403 })
    : Response.json({ code: 200, data: { catalog } }))
  vi.stubGlobal('fetch', fetcher)
  render(<BusinessFlowScreen flowKey="procurement" />)
  const graph = await screen.findByRole('img', { name: '采购业务链路' })
  expect(graph.getAttribute('data-captions')).toBe('办理请购|办理订单|查看库存')
})

it('岗位业务流程视图展示岗位说明并加载对应流程图谱', async () => {
  seedSession()
  stubFlowFetch()
  render(<RoleBusinessFlow role="procurement" />)
  expect(screen.getByRole('region', { name: '业务流程' })).toBeTruthy()
  expect(screen.getByText(ROLE_BUSINESS_FLOWS.procurement.description)).toBeTruthy()
  const graph = await screen.findByRole('img', { name: '采购业务链路' })
  expect(graph.getAttribute('data-render')).toBe('svg')
})

it('经营岗位省略流程标识时读取流程列表并加载首个流程', async () => {
  seedSession()
  const fetcher = vi.fn(async (input: string) => {
    if (input === '/yuanshu-workbench/business-flows') {
      return Response.json({ code: 200, data: { items: [{ key: 'procurement', title: '采购业务链路' }] } })
    }
    return flowResponse(input) ?? Response.json({ code: 404, message: 'not found' }, { status: 404 })
  })
  vi.stubGlobal('fetch', fetcher)
  render(<RoleBusinessFlow role="executive" />)
  expect(await screen.findByRole('img', { name: '采购业务链路' })).toBeTruthy()
  expect(screen.getByRole('combobox', { name: '选择业务流程' })).toBeTruthy()
  expect(fetcher.mock.calls.map(call => call[0])).toEqual([
    '/yuanshu-workbench/business-flows',
    '/yuanshu-workbench/business-flows/procurement',
    '/yuanshu-workbench/business-flows/procurement/counts',
  ])
})

it('请求期间静默刷新令牌后仍展示同一登录的图谱', async () => {
  localStorage.setItem('workbench-client-token', 'refresh-before')
  localStorage.setItem('yuanshu-active-tenant', 'shaoshi')
  vi.stubGlobal('fetch', vi.fn(async (input: string) => {
    localStorage.setItem('workbench-client-token', 'refresh-after')
    recordRefreshedAccess('refresh-before', 'refresh-after')
    if (input.endsWith('/counts')) return Response.json({ code: 200, data: { nodeTotals: {} } })
    return Response.json({ code: 200, data: { catalog } })
  }))
  render(<BusinessFlowScreen flowKey="procurement" />)
  expect(await screen.findByRole('img', { name: '采购业务链路' })).toBeTruthy()
})

it('请求期间手动切换登录凭证时拒绝展示旧身份图谱', async () => {
  localStorage.setItem('workbench-client-token', 'account-a')
  localStorage.setItem('yuanshu-active-tenant', 'shaoshi')
  vi.stubGlobal('fetch', vi.fn(async (input: string) => {
    localStorage.setItem('workbench-client-token', 'account-b')
    if (input.endsWith('/counts')) return Response.json({ code: 200, data: { nodeTotals: {} } })
    return Response.json({ code: 200, data: { catalog } })
  }))
  render(<BusinessFlowScreen flowKey="procurement" />)
  expect(await screen.findByText(/登录身份已切换/)).toBeTruthy()
  expect(screen.queryByRole('img')).toBeNull()
})

it('岗位流程映射覆盖各角色工作台，经营工作台可切换全部已发布流程', () => {
  expect(Object.fromEntries(Object.entries(ROLE_BUSINESS_FLOWS).map(([role, config]) => [role, config.flowKey]))).toEqual({
    procurement: 'procurement', materials: 'materials', quality: 'quality', finance: 'finance',
    hr: 'hr', engineering: 'engineering', executive: undefined,
  })
  for (const config of Object.values(ROLE_BUSINESS_FLOWS)) {
    expect(config.description.trim()).not.toBe('')
  }
})
