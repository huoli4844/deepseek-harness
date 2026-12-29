/** 个人采购工作台投影：仅保留买手、审批人、申请人与供应商负责人为本人的事项，不把公共队列冒充个人待办。 */
import type { PersonalAccess } from '../../shared/personal-identity.ts'
import type { ProcurementDashboardData, ProcurementRecord } from './dashboard-model.ts'
import type { ProcurementT, ReadResult } from './model.ts'
import { procurementDate } from './viewmodel.ts'
import { buildProcurementWorkspace, type ProcurementListItem } from './procurement-workspace.ts'

/** 个人采购事项筛选键。 */
export type ProcurementPersonalFilter = 'all' | 'order' | 'requisition' | 'supplier'
/** 个人采购事项时间分组；公共队列单列，不进入个人分组。 */
export type ProcurementPersonalGroupKey = 'overdue' | 'due' | 'open' | 'public'
/** 个人采购事项状态色语义。 */
export type ProcurementPersonalTone = 'warn' | 'accent' | 'ok' | 'neutral'

/** 个人采购工作台中的一条待处理事项。 */
export interface ProcurementPersonalItem {
  readonly id: string
  readonly kind: 'order' | 'requisition' | 'supplier'
  readonly filter: Exclude<ProcurementPersonalFilter, 'all'>
  readonly group: ProcurementPersonalGroupKey
  readonly title: string
  readonly status: string
  readonly statusTone: ProcurementPersonalTone
  readonly summary: string
  readonly meta: string
  readonly side?: string
  readonly tags: readonly string[]
  readonly fields: readonly { readonly label: string; readonly value: string }[]
  readonly promptContext: string
  readonly assistantPrompts: readonly string[]
  readonly source: ProcurementListItem
}

/** 个人工作台顶部概览指标。 */
export interface ProcurementPersonalKpi {
  readonly key: ProcurementPersonalFilter
  readonly label: string
  readonly value: string
  readonly detail: string
  readonly tone: 'hot' | 'neutral'
}

/** 个人工作台时间分组。 */
export interface ProcurementPersonalGroup {
  readonly key: ProcurementPersonalGroupKey
  readonly label: string
  readonly items: readonly ProcurementPersonalItem[]
}

/** 个人工作台数据状态提示。 */
export interface ProcurementPersonalNotice {
  readonly key: string
  readonly label: string
  readonly state: 'loading' | 'denied' | 'failure'
}

/** 交付风险分组的数量；来源未全部就绪时界面不提供风险筛选入口。 */
export interface ProcurementPersonalRiskCounts {
  readonly overdue: number
  readonly due: number
}

/** 个人采购工作台完整投影；公共队列待转订单请购单独列出，不计入个人待办与计数。 */
export interface ProcurementPersonalWorkbench {
  readonly state: PersonalAccess['state']
  readonly items: readonly ProcurementPersonalItem[]
  readonly publicItems: readonly ProcurementPersonalItem[]
  readonly groups: readonly ProcurementPersonalGroup[]
  readonly kpis: readonly ProcurementPersonalKpi[]
  readonly counts: Readonly<Record<ProcurementPersonalFilter, number>>
  readonly riskCounts: ProcurementPersonalRiskCounts
  readonly notices: readonly ProcurementPersonalNotice[]
  readonly queueNote: string
}

const GROUP_ORDER: readonly ProcurementPersonalGroupKey[] = ['overdue', 'due', 'open']
const GROUP_LABELS: Readonly<Record<ProcurementPersonalGroupKey, string>> = {
  overdue: '已逾期', due: '七日内到期', open: '待处理', public: '公共队列',
}
const ENDED_ORDER = new Set(['completed', 'cancelled', 'canceled', 'rejected', 'closed'])
const ENDED_REQUISITION = new Set(['completed', 'closed', 'cancelled', 'canceled', 'rejected', 'converted'])
const ORDER_PROMPTS = ['汇总我负责的这个订单交付进展', '给出逾期交付的跟进建议'] as const
const REQUISITION_PROMPTS = ['汇总我这项请购的审批与推进状态', '给出下一步推进建议'] as const
const SUPPLIER_PROMPTS = ['汇总这家供应商准入待办要点', '列出准入前需要核对的材料'] as const

function rows(result: ReadResult<readonly ProcurementRecord[]> | undefined): readonly ProcurementRecord[] {
  return result?.state === 'ready' ? result.data : []
}

function text(value: unknown): string {
  return typeof value === 'string' || typeof value === 'number' ? String(value).trim() : ''
}

function sameUser(value: unknown, userId: number): boolean {
  return text(value) === String(userId)
}

function stateLabel(state: 'loading' | 'denied' | 'failure'): string {
  return state === 'denied' ? '权限受限' : state === 'failure' ? '读取失败' : '正在读取'
}

function sourceState(result: ReadResult<unknown> | undefined): 'ready' | 'loading' | 'denied' | 'failure' {
  return result?.state ?? 'loading'
}

function dayOf(value: unknown): string | undefined {
  const raw = text(value)
  if (raw === '') return undefined
  const date = procurementDate(raw)
  return date === '— — —' ? undefined : date
}

function groupOf(date: string | undefined, today: string, end: string): ProcurementPersonalGroupKey {
  if (date === undefined) return 'open'
  if (date < today) return 'overdue'
  if (date <= end) return 'due'
  return 'open'
}

function buildItem(kind: ProcurementPersonalItem['kind'], item: ProcurementListItem,
  group: ProcurementPersonalGroupKey, tags: readonly string[]): ProcurementPersonalItem {
  const prompts = kind === 'order' ? ORDER_PROMPTS : kind === 'requisition' ? REQUISITION_PROMPTS : SUPPLIER_PROMPTS
  return {
    id: `${kind}:${item.id}`, kind, filter: kind, group,
    title: item.title, status: item.status, statusTone: item.statusTone,
    summary: item.summary, meta: item.meta,
    ...(item.side === undefined ? {} : { side: item.side }),
    tags, fields: item.fields,
    promptContext: `待办类型：${tags.join('、')}\n${item.promptContext}`,
    assistantPrompts: prompts,
    source: item,
  }
}

/**
 * 根据授权快照、员工身份与权限生成个人采购待办。
 * @param data - 采购综合数据快照。
 * @param access - 当前员工身份与权限。
 * @param t - 采购文案翻译函数。
 * @param now - 当前时间，用于北京时间日期分组。
 * @returns 个人待办、分组、概览与状态提示。
 */
export function personalProcurementWorkbench(data: ProcurementDashboardData | undefined,
  access: PersonalAccess | undefined, t: ProcurementT, now = new Date()): ProcurementPersonalWorkbench {
  const identity = access ?? { state: 'loading' as const }
  const emptyCounts: Record<ProcurementPersonalFilter, number> = { all: 0, order: 0, requisition: 0, supplier: 0 }
  const queueNote = '已批准待转订单的请购属于公共队列，尚未分配负责人，不计入个人待办；订单与请购读取完成后单独列出。'
  if (identity.state !== 'ready') {
    return { state: identity.state, items: [], publicItems: [], groups: [], kpis: [],
      counts: emptyCounts, riskCounts: { overdue: 0, due: 0 }, notices: [], queueNote }
  }
  const me = identity.userId
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' }).format(now)
  const end = new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1,
    Number(today.slice(8)) + 7)).toISOString().slice(0, 10)
  const workspace = buildProcurementWorkspace(data, t)
  const orderMap = new Map(workspace.orders.map(item => [item.id, item]))
  const requisitionMap = new Map(workspace.requisitions.map(item => [item.id, item]))
  const supplierMap = new Map(workspace.suppliers.map(item => [item.id, item]))
  const orderRows = rows(data?.details).length > 0 || data?.details?.state === 'ready' ? rows(data?.details) : rows(data?.orders)
  const orderRead = data?.details?.state === 'ready' ? data.details : data?.orders
  // 已批准请购是否已转订单以订单关联的 pr_id 核对；订单来源未就绪时不推断未转订单。
  const orderPrIds = new Set(orderRows.map(row => text(row.pr_id)).filter(value => value !== ''))
  const items: ProcurementPersonalItem[] = []
  const publicItems: ProcurementPersonalItem[] = []
  for (const row of orderRows) {
    if (!sameUser(row.buyer_user_id, me)) continue
    if (ENDED_ORDER.has(text(row.status).toLowerCase())) continue
    const item = orderMap.get(text(row.id))
    if (item === undefined) continue
    const promised = dayOf(row.promised_date)
    const group = row.is_overdue === true || (promised !== undefined && promised < today)
      ? 'overdue' : groupOf(promised, today, end)
    items.push(buildItem('order', item, group, row.is_overdue === true ? ['我负责的采购订单', '已逾期'] : ['我负责的采购订单']))
  }
  for (const row of rows(data?.requisitions)) {
    const status = text(row.status).toLowerCase()
    if (ENDED_REQUISITION.has(status)) continue
    // 已批准请购待转订单时进入公共队列；状态 approved 来自后台状态枚举，已关联订单的记录不再列待转。
    if (status === 'approved') {
      if (orderRead?.state === 'ready' && !orderPrIds.has(text(row.id))) {
        const item = requisitionMap.get(text(row.id))
        if (item !== undefined) publicItems.push(buildItem('requisition', item, 'public', ['公共队列', '已批准待转订单']))
      }
      continue
    }
    const tags: string[] = []
    if (sameUser(row.approver_user_id, me) && status === 'pending') tags.push('待我审批')
    if (sameUser(row.applicant_user_id, me)) tags.push('我的请购')
    if (tags.length === 0) continue
    const item = requisitionMap.get(text(row.id))
    if (item !== undefined) items.push(buildItem('requisition', item, groupOf(dayOf(row.required_date), today, end), tags))
  }
  for (const row of rows(data?.suppliers)) {
    if (!sameUser(row.owner_user_id, me)) continue
    const status = text(row.status)
    if (status !== '1' && status !== '') continue
    if (text(row.admission_status).toLowerCase() !== 'pending') continue
    const item = supplierMap.get(text(row.id))
    if (item !== undefined) items.push(buildItem('supplier', item, 'open', ['待我跟进准入']))
  }
  const groupIndex = new Map(GROUP_ORDER.map((key, index) => [key, index]))
  const compareItems = (left: ProcurementPersonalItem, right: ProcurementPersonalItem): number => {
    const groupDiff = (groupIndex.get(left.group) ?? 0) - (groupIndex.get(right.group) ?? 0)
    if (groupDiff !== 0) return groupDiff
    const leftDate = left.side ?? '9999', rightDate = right.side ?? '9999'
    return leftDate.localeCompare(rightDate, 'zh-CN', { numeric: true })
      || left.title.localeCompare(right.title, 'zh-CN', { numeric: true })
  }
  items.sort(compareItems)
  publicItems.sort(compareItems)
  const groups = GROUP_ORDER.map(key => ({ key, label: GROUP_LABELS[key], items: items.filter(item => item.group === key) }))
    .filter(group => group.items.length > 0)
  const counts: Record<ProcurementPersonalFilter, number> = {
    all: items.length,
    order: items.filter(item => item.filter === 'order').length,
    requisition: items.filter(item => item.filter === 'requisition').length,
    supplier: items.filter(item => item.filter === 'supplier').length,
  }
  const states = {
    order: sourceState(orderRead),
    requisition: sourceState(data?.requisitions),
    supplier: sourceState(data?.suppliers),
  }
  const overdue = items.filter(item => item.group === 'overdue').length
  const due = items.filter(item => item.group === 'due').length
  const incomplete = Object.values(states).some(state => state !== 'ready')
  const kpis: ProcurementPersonalKpi[] = [
    { key: 'all', label: '我的待办', value: `${counts.all} 项`, tone: overdue > 0 || counts.all > 0 ? 'hot' : 'neutral',
      detail: `${overdue > 0 ? `已逾期 ${overdue} 项 · ` : ''}${due > 0 ? `七日内到期 ${due} 项` : '暂无临期或逾期'}${incomplete ? ' · 部分来源未就绪' : ''}` },
    ...(['order', 'requisition', 'supplier'] as const).map((key) => {
      const state = states[key]
      const label = key === 'order' ? '我的订单' : key === 'requisition' ? '我的请购' : '待我跟进准入'
      const detail = key === 'order' ? '买手为本人的未完结订单'
        : key === 'requisition' ? '待我审批或我发起的未完结请购' : '负责人为本人的待准入供应商'
      return { key, label, tone: state === 'ready' && counts[key] > 0 ? 'hot' : 'neutral',
        value: state === 'ready' ? `${counts[key]} 项` : '— — —',
        detail: state === 'ready' ? detail : stateLabel(state) } satisfies ProcurementPersonalKpi
    }),
  ]
  const notices: ProcurementPersonalNotice[] = []
  const labels: readonly [string, string, 'ready' | 'loading' | 'denied' | 'failure'][] = [
    ['orders', '采购订单', states.order],
    ['requisitions', '请购单', states.requisition],
    ['suppliers', '供应商档案', states.supplier],
  ]
  for (const [key, label, state] of labels) {
    if (state !== 'ready') notices.push({ key, label, state })
  }
  return { state: 'ready', items, publicItems, groups, kpis, counts, riskCounts: { overdue, due }, notices, queueNote }
}

/** 将当前个人待办对象与用户问题合并，供采购助手会话使用。 */
export function personalProcurementAssistantPrompt(item: ProcurementPersonalItem, question: string): string {
  return `请基于以下我的采购待办对象回答问题或生成核对摘要。\n${item.promptContext}\n\n问题：${question}`
}
