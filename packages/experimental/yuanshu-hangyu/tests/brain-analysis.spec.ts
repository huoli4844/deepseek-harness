// @vitest-environment node
/** 验证实时分析的判定模型与画布布局：异常展开为判定数据，节点按依赖分层并生成连线。 */
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { describe, expect, it } from 'vitest'
import { analysisSnapshot } from './fixtures/analysis-snapshot.ts'

const root = new URL('../demo/brain/', import.meta.url)

interface AnalysisCase {
  readonly id: string
  readonly group: string
  readonly ontology: {
    readonly cls: string
    readonly label: string
    readonly kind: string
    readonly instances: number
    readonly relations: readonly { readonly raw: string }[]
  }
  readonly impact: readonly { readonly label: string; readonly value: string }[]
  readonly agents: readonly { readonly name: string }[]
  readonly instance: readonly { readonly label: string; readonly value: string }[]
  readonly plan: { readonly title: string; readonly steps: readonly string[]; readonly derived: boolean }
  readonly evidence: { readonly knowledge: readonly { readonly id: string }[] }
}

interface AnalysisModel {
  build(snapshot: unknown): {
    readonly cases: readonly AnalysisCase[]
    readonly counts: Record<string, number>
    readonly meta: Record<string, unknown>
  }
}

interface Graph {
  readonly nodes: readonly { readonly kind: string; readonly status?: string; readonly deps: readonly string[] }[]
  readonly edges: readonly { readonly from: string; readonly to: string; readonly status: string }[]
}

interface ConversationModel {
  toGraph(payload: unknown): Graph
}

interface LayoutNode {
  readonly id: string
  x?: number
  y?: number
}

interface LayoutEdge {
  readonly from: string
  readonly to: string
  d?: string
}

interface AnalysisLayout {
  layout(
    nodes: LayoutNode[], edges: LayoutEdge[], positions?: Record<string, { x: number; y: number }>,
  ): { readonly width: number; readonly height: number }
}

/** 在仅含 window 的沙箱里加载演示脚本，返回其挂载的全局对象。 */
function load(file: string): Record<string, unknown> {
  const windowObject: Record<string, unknown> = {}
  const code = readFileSync(new URL(file, root), 'utf8')
  runInNewContext(code, { window: windowObject }, { filename: file })
  return windowObject
}

const snapshot = analysisSnapshot
const model = load('brain-analysis-model.js').HangyuAnalysisModel as AnalysisModel
const layout = load('brain-analysis-view.js').HangyuAnalysisLayout as AnalysisLayout
const vm = model.build(snapshot)
const caseOf = (id: string): AnalysisCase => {
  const item = vm.cases.find(candidate => candidate.id === id)
  if (!item) throw new Error(`缺少分析案例：${id}`)
  return item
}

function itemAt<T>(items: readonly T[], index: number): T {
  const item = items[index]
  if (item === undefined) throw new Error(`缺少测试项：${index}`)
  return item
}

/** 追加一条人工异常，模拟用户在表单里手填编号。 */
function withManualEvent(): unknown {
  return {
    ...snapshot,
    items: snapshot.items.map(item => item.domain === 'events'
      ? { domain: 'events', payload: { records: [{
        event_id: 'EV-NEW', at: '人工新增', type: '人工异常', object: 'ZZ-01', source: '人工新增',
        rule: '', severity: 'warning', summary: '人工新增异常',
      }] } }
      : item),
  }
}

describe('实时分析判定模型', () => {
  it('默认快照规模与可识别异常数量', () => {
    expect(vm.counts).toMatchObject({ cases: 4, classes: 5, links: 4, rules: 3, actions: 3, knowledge: 2 })
    expect(vm.meta).toMatchObject({ dataset: 'hangyu-manufacturing-prototype', version: 1, dataKind: 'simulation' })
  })

  it('停机异常给出设备类、影响面与候选方案', () => {
    const item = caseOf('EV-03')
    expect(item.group).toBe('device')
    expect(item.ontology).toMatchObject({ cls: 'Equipment', label: '设备', kind: '对象', instances: 42 })
    expect(item.ontology.relations.map(rel => rel.raw)).toContain('Equipment—施事→Operation')
    expect(item.impact.some(row => row.label === '停机时长' && row.value.includes('135'))).toBe(true)
    expect(item.agents.map(agent => agent.name)).toEqual(['设备智能体', '排产智能体', '质量智能体'])
    expect(item.plan.steps.join(' ')).toContain('改派设备')
    expect(item.evidence.knowledge.map(entry => entry.id)).toContain('KB-C2')
  })

  it('物料盘亏按批次号补匹配订单，并关联齐套知识候选', () => {
    const item = caseOf('EV-04')
    expect(item.ontology.label).toBe('物料')
    expect(item.instance.some(row => row.label === '账实差' && row.value === '-110 件')).toBe(true)
    const relatedOrders = item.impact.find(row => row.label === '关联订单')
    expect(relatedOrders?.value).toBe('ORD-006、ORD-025')
    expect(item.plan.title).toBe('插单评审增加物料齐套预检')
  })

  it('人工新增且无事件记录的异常仍可判定，未知字段保留未知', () => {
    const manual = model.build(withManualEvent()).cases.find(item => item.id === 'EV-NEW')
    if (!manual) throw new Error('模型没有返回人工新增事件')
    expect(manual.group).toBe('other')
    expect(manual.instance).toEqual([])
    expect(manual.plan.derived).toBe(true)
    expect(JSON.stringify(manual)).not.toContain('NaN')
  })

  it('同一快照重复构建结果稳定', () => {
    const again = model.build(snapshot)
    expect(JSON.stringify(again.cases)).toBe(JSON.stringify(vm.cases))
  })
})

describe('会话轨迹适配', () => {
  const conversation = load('brain-analysis-conversation.js').HangyuConversation as ConversationModel
  const payload = {
    type: 'hangyu-trajectory', at: 1_766_000_000_000, running: 1,
    items: [
      { id: 'c1', kind: 'input', title: '用户消息', subtitle: '查库存', meta: '本轮输入', status: 'done', parentId: null, detail: [{ label: '内容', value: '查库存' }] },
      { id: 'c2', kind: 'conclusion', title: '助手结论', subtitle: '先查库存', meta: '助手输出', status: 'done', parentId: 'c1', detail: [] },
      { id: 'c3', kind: 'subagent', title: 'subagent', subtitle: '核对库存', meta: '完成', status: 'done', parentId: 'c2', detail: [] },
      { id: 'c4', kind: 'tool', title: 'grep', subtitle: 'MAT', meta: '调用中', status: 'calling', parentId: 'c3', detail: [] },
    ],
  }

  it('按父子关系生成节点与连线，子智能体保留分叉', () => {
    const graph = conversation.toGraph(payload)
    expect(graph.nodes.map(node => node.kind)).toEqual(['input', 'conclusion', 'subagent', 'tool'])
    expect(itemAt(graph.nodes, 2).deps).toEqual(['c2'])
    expect(itemAt(graph.nodes, 3)).toMatchObject({ kind: 'tool', status: 'calling', deps: ['c3'] })
    expect(graph.edges).toEqual([
      { from: 'c1', to: 'c2', status: 'done' },
      { from: 'c2', to: 'c3', status: 'done' },
      { from: 'c3', to: 'c4', status: 'active' },
    ])
  })

  it('工具编排节点下的多个调用并行分叉，结论再汇聚回这些调用', () => {
    const graph = conversation.toGraph({
      type: 'hangyu-trajectory',
      items: [
        { id: 's1', kind: 'step', title: '工具编排', subtitle: 'read · read', status: 'done', parentId: null },
        { id: 't1', kind: 'tool', title: 'read', subtitle: 'a.md', status: 'done', parentId: 's1' },
        { id: 't2', kind: 'tool', title: 'read', subtitle: 'b.md', status: 'done', parentId: 's1' },
        { id: 'k1', kind: 'conclusion', title: '助手结论', subtitle: '读完', status: 'done', parentId: 's1', parentIds: ['t1', 't2'] },
      ],
    })
    expect(graph.edges).toEqual([
      { from: 's1', to: 't1', status: 'done' },
      { from: 's1', to: 't2', status: 'done' },
      { from: 't1', to: 'k1', status: 'done' },
      { from: 't2', to: 'k1', status: 'done' },
    ])
    expect(itemAt(graph.nodes, 0).kind).toBe('step')
    expect(itemAt(graph.nodes, 3).deps).toEqual(['t1', 't2'])
  })

  it('非法帧或缺失父节点不会造出脏连线', () => {
    expect(conversation.toGraph(null)).toEqual({ nodes: [], edges: [] })
    const orphan = conversation.toGraph({ type: 'hangyu-trajectory', items: [{ id: 'x', kind: 'tool', parentId: 'missing' }] })
    expect(orphan.nodes).toHaveLength(1)
    expect(orphan.edges).toEqual([])
  })
})

describe('画布布局', () => {
  it('按最长依赖路径分层，同层节点纵向排列', () => {
    const nodes: LayoutNode[] = [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }]
    const edges: LayoutEdge[] = [{ from: 'a', to: 'b' }, { from: 'b', to: 'c' }, { from: 'a', to: 'd' }]
    const size = layout.layout(nodes, edges)
    expect(itemAt(nodes, 0).x).toBe(26)
    expect(itemAt(nodes, 1).x).toBe(26 + 286)
    expect(itemAt(nodes, 2).x).toBe(26 + 572)
    expect(itemAt(nodes, 3).x).toBe(26 + 286)
    expect(itemAt(nodes, 1).y).toBe(26)
    expect(itemAt(nodes, 3).y).toBe(26 + 120)
    expect(size.width).toBeGreaterThan(26 + 572 + 238)
    expect(size.height).toBe(26 + 120 + 94 + 26)
  })

  it('手动坐标优先于自动分层，边缘连线仍按最终位置计算', () => {
    const nodes: LayoutNode[] = [{ id: 'a' }, { id: 'b' }]
    const edges: LayoutEdge[] = [{ from: 'a', to: 'b' }]
    layout.layout(nodes, edges, { b: { x: 600, y: 320 } })
    expect(itemAt(nodes, 1)).toMatchObject({ x: 600, y: 320 })
    expect(itemAt(edges, 0).d).toContain('600 367')
    const size = layout.layout(nodes, edges, { b: { x: 600, y: 320 } })
    expect(size.width).toBeGreaterThan(600)
  })

  it('连线使用三次贝塞尔路径，缺节点时不生成路径', () => {
    const nodes: LayoutNode[] = [{ id: 'a' }, { id: 'b' }]
    const edges: LayoutEdge[] = [{ from: 'a', to: 'b' }, { from: 'a', to: 'ghost' }]
    layout.layout(nodes, edges)
    expect(itemAt(edges, 0).d).toMatch(/^M\d+ \d+ C/u)
    expect(itemAt(edges, 1).d).toBe('')
  })
})
