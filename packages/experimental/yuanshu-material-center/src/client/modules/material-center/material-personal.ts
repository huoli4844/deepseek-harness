/** 个人物资工作台投影：仅保留分配给当前员工的到货收货与盘点任务，不把仓库公共风险冒充个人待办。 */
import type { WorkbenchT } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { BusinessRecord } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { PersonalAccess } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { MaterialRead, MaterialSnapshot } from './model.ts'
import { materialDate, materialText } from './selectors.ts'
import { buildMaterialWorkspace, type MaterialListItem } from './material-workspace.ts'

/** 个人物资事项筛选键。 */
export type MaterialPersonalFilter = 'all' | 'arrival' | 'stock-check'
/** 个人物资事项时间分组。 */
export type MaterialPersonalGroupKey = 'overdue' | 'due' | 'open'
/** 个人物资事项状态色语义。 */
export type MaterialPersonalTone = 'warn' | 'accent' | 'ok' | 'neutral'

/** 个人物资工作台中的一条待处理事项。 */
export interface MaterialPersonalItem {
  readonly id: string
  readonly kind: 'arrival' | 'stock-check'
  readonly filter: Exclude<MaterialPersonalFilter, 'all'>
  readonly group: MaterialPersonalGroupKey
  readonly title: string
  readonly status: string
  readonly statusTone: MaterialPersonalTone
  readonly summary: string
  readonly meta: string
  readonly side?: string
  readonly tags: readonly string[]
  readonly fields: readonly { readonly label: string; readonly value: string }[]
  readonly promptContext: string
  readonly assistantPrompts: readonly string[]
  readonly source: MaterialListItem
}

/** 个人工作台顶部概览指标。 */
export interface MaterialPersonalKpi {
  readonly key: MaterialPersonalFilter
  readonly label: string
  readonly value: string
  readonly detail: string
  readonly tone: 'hot' | 'neutral'
}

/** 个人工作台时间分组。 */
export interface MaterialPersonalGroup {
  readonly key: MaterialPersonalGroupKey
  readonly label: string
  readonly items: readonly MaterialPersonalItem[]
}

/** 个人工作台数据状态提示。 */
export interface MaterialPersonalNotice {
  readonly key: string
  readonly label: string
  readonly state: 'loading' | 'denied' | 'failure'
}

/** 个人物资工作台完整投影。 */
export interface MaterialPersonalWorkbench {
  readonly state: PersonalAccess['state']
  readonly items: readonly MaterialPersonalItem[]
  readonly groups: readonly MaterialPersonalGroup[]
  readonly kpis: readonly MaterialPersonalKpi[]
  readonly counts: Readonly<Record<MaterialPersonalFilter, number>>
  readonly notices: readonly MaterialPersonalNotice[]
  readonly riskNote: string
}

const GROUP_ORDER: readonly MaterialPersonalGroupKey[] = ['overdue', 'due', 'open']
const GROUP_LABELS: Readonly<Record<MaterialPersonalGroupKey, string>> = {
  overdue: '已逾期', due: '七日内到期', open: '待处理',
}
const ENDED = new Set(['closed', 'completed', 'resolved', 'cancelled', 'canceled', 'archived'])
const ARRIVAL_PROMPTS = ['汇总我这项到货收货需要核对的信息', '核对该到货关联的采购单与检验状态'] as const
const CHECK_PROMPTS = ['汇总我负责的这项盘点要点', '列出盘点完成前需要核对的差异'] as const

function rows(read: MaterialRead | undefined): readonly BusinessRecord[] {
  return read?.state === 'ready' ? read.rows : []
}

function sameUser(value: unknown, userId: number): boolean {
  return materialText(value).trim() === String(userId)
}

function parseJsonArray(text: string): unknown[] | undefined {
  let parsed: unknown
  try { parsed = JSON.parse(text) } catch (error) {
    // 非 JSON 数组时返回未解析，由调用方按分隔文本继续匹配。
    void error
    return undefined
  }
  return Array.isArray(parsed) ? parsed : undefined
}

function includesUser(value: unknown, userId: number): boolean {
  const target = String(userId)
  if (Array.isArray(value)) return value.some(item => materialText(item).trim() === target)
  const text = materialText(value).trim()
  if (text === '') return false
  if (text.startsWith('[')) {
    const parsed = parseJsonArray(text)
    if (parsed !== undefined) return parsed.some(item => materialText(item).trim() === target)
  }
  return text.split(/[,\s，、;；]+/u).some(item => item === target)
}

function stateLabel(state: 'loading' | 'denied' | 'failure'): string {
  return state === 'denied' ? '权限受限' : state === 'failure' ? '读取失败' : '正在读取'
}

function sourceState(read: MaterialRead | undefined): 'ready' | 'loading' | 'denied' | 'failure' {
  return read?.state ?? 'loading'
}

function groupOf(value: unknown, today: string, end: string): MaterialPersonalGroupKey {
  const date = materialDate(value)
  if (date === undefined) return 'open'
  if (date < today) return 'overdue'
  if (date <= end) return 'due'
  return 'open'
}

/** 核对盘点单状态是否仍未结束。 */
function openCheck(row: BusinessRecord): boolean {
  if (materialText(row.actual_date) !== '') return false
  return !ENDED.has(materialText(row.status).toLowerCase())
}

function buildPersonalItem(kind: MaterialPersonalItem['kind'], item: MaterialListItem,
  group: MaterialPersonalGroupKey): MaterialPersonalItem {
  const tags = kind === 'arrival' ? ['待我收货'] : ['待我盘点']
  return {
    id: `${kind}:${item.id}`, kind, filter: kind, group,
    title: item.title, status: item.status, statusTone: item.statusTone,
    summary: item.summary, meta: item.meta,
    ...(item.side === undefined ? {} : { side: item.side }),
    tags, fields: item.fields,
    promptContext: `待办类型：${tags[0]}\n${item.promptContext}`,
    assistantPrompts: kind === 'arrival' ? ARRIVAL_PROMPTS : CHECK_PROMPTS,
    source: item,
  }
}

/**
 * 根据授权快照与当前员工身份生成个人物资待办。
 * @param snapshot - 物资快照，包含身份读取状态。
 * @param access - 当前员工身份与权限。
 * @param t - 物资文案翻译函数。
 * @param now - 当前时间，用于北京时间日期分组。
 * @returns 个人待办、分组、概览与状态提示。
 */
export function personalMaterialWorkbench(snapshot: MaterialSnapshot | undefined,
  access: PersonalAccess | undefined, t: WorkbenchT, now = new Date()): MaterialPersonalWorkbench {
  const identity = access ?? snapshot?.identity ?? { state: 'loading' }
  const emptyCounts: Record<MaterialPersonalFilter, number> = { all: 0, arrival: 0, 'stock-check': 0 }
  const riskNote = '仓库公共风险（低库存、负库存等）不属于个人待办，请在“库存分析”或“库存台账”中核对。'
  if (identity.state !== 'ready') {
    return { state: identity.state, items: [], groups: [], kpis: [], counts: emptyCounts, notices: [], riskNote }
  }
  const me = identity.userId
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' }).format(now)
  const end = new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1,
    Number(today.slice(8)) + 7)).toISOString().slice(0, 10)
  const workspace = buildMaterialWorkspace(snapshot, t)
  const arrivals = new Map(workspace.arrivals.map(item => [item.id, item]))
  const checks = new Map(workspace.stockChecks.map(item => [item.id, item]))
  const items: MaterialPersonalItem[] = []
  for (const row of rows(snapshot?.arrivals)) {
    if (!sameUser(row.received_by, me) && !sameUser(row.arrival_user_id, me)) continue
    const status = materialText(row.status).toLowerCase()
    if (materialText(row.received_at) !== '' || ['cancelled', 'canceled', 'completed', 'received'].includes(status)) continue
    const item = arrivals.get(materialText(row.id))
    if (item !== undefined) items.push(buildPersonalItem('arrival', item, groupOf(row.arrived_date, today, end)))
  }
  for (const row of rows(snapshot?.['stock-checks'])) {
    if (!sameUser(row.check_leader_id, me) && !includesUser(row.checker_ids, me)) continue
    if (!openCheck(row)) continue
    const item = checks.get(materialText(row.id))
    if (item !== undefined) items.push(buildPersonalItem('stock-check', item, groupOf(row.planned_date, today, end)))
  }
  const groupIndex = new Map(GROUP_ORDER.map((key, index) => [key, index]))
  items.sort((left, right) => {
    const groupDiff = (groupIndex.get(left.group) ?? 0) - (groupIndex.get(right.group) ?? 0)
    if (groupDiff !== 0) return groupDiff
    const leftDate = left.side ?? '9999', rightDate = right.side ?? '9999'
    return leftDate.localeCompare(rightDate, 'zh-CN', { numeric: true })
      || left.title.localeCompare(right.title, 'zh-CN', { numeric: true })
  })
  const groups = GROUP_ORDER.map(key => ({ key, label: GROUP_LABELS[key], items: items.filter(item => item.group === key) }))
    .filter(group => group.items.length > 0)
  const counts: Record<MaterialPersonalFilter, number> = {
    all: items.length,
    arrival: items.filter(item => item.filter === 'arrival').length,
    'stock-check': items.filter(item => item.filter === 'stock-check').length,
  }
  const states = { arrival: sourceState(snapshot?.arrivals), 'stock-check': sourceState(snapshot?.['stock-checks']) }
  const overdue = items.filter(item => item.group === 'overdue').length
  const due = items.filter(item => item.group === 'due').length
  const incomplete = Object.values(states).some(state => state !== 'ready')
  const overview = [
    ...(overdue > 0 ? [`已逾期 ${overdue} 项`] : []),
    ...(due > 0 ? [`七日内到期 ${due} 项`] : []),
    ...(overdue === 0 && due === 0 ? ['暂无临期或逾期'] : []),
    ...(incomplete ? ['部分来源未就绪'] : []),
  ].join(' · ')
  const kpis: MaterialPersonalKpi[] = [
    { key: 'all', label: '我的待处理', value: `${counts.all} 项`, tone: overdue > 0 || counts.all > 0 ? 'hot' : 'neutral',
      detail: overview },
    ...(['arrival', 'stock-check'] as const).map((key) => {
      const state = states[key]
      const label = key === 'arrival' ? '待我收货' : '待我盘点'
      const detail = key === 'arrival' ? '到货接收人或到货人为本人的未收货记录' : '盘点负责人或盘点人为本人的未完成盘点'
      return { key, label, tone: state === 'ready' && counts[key] > 0 ? 'hot' : 'neutral',
        value: state === 'ready' ? `${counts[key]} 项` : '— — —',
        detail: state === 'ready' ? detail : stateLabel(state) } satisfies MaterialPersonalKpi
    }),
  ]
  const notices: MaterialPersonalNotice[] = []
  const labels: readonly [string, string, 'ready' | 'loading' | 'denied' | 'failure'][] = [
    ['arrivals', '到货记录', states.arrival],
    ['stock-checks', '盘点单', states['stock-check']],
  ]
  for (const [key, label, state] of labels) {
    if (state !== 'ready') notices.push({ key, label, state })
  }
  return { state: 'ready', items, groups, kpis, counts, notices, riskNote }
}

/**
 * 将当前个人待办对象与用户问题合并，供物资助手会话使用。
 * @param item - 当前选中的个人物资待办。
 * @param question - 用户输入的问题或核对要求。
 * @returns 带入对象字段上下文的助手提示词。
 */
export function personalMaterialAssistantPrompt(item: MaterialPersonalItem, question: string): string {
  return `请基于以下我的物资待办对象回答问题或生成核对摘要。\n${item.promptContext}\n\n问题：${question}`
}
