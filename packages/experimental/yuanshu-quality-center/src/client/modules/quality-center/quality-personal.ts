/** 个人质量工作台投影：仅保留当前员工负责或检验的质量事项，并按截止时间分组。 */
import type { WorkbenchT } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { BusinessRecord } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { QualityIdentity, QualityRead, QualitySnapshot } from './model.ts'
import { buildQualityWorkspace, type QualityListItem } from './quality-workspace.ts'
import { qualityActionView } from './quality-write.ts'
import { qualityDate, qualityText } from './selectors.ts'

/** 个人质量事项筛选键。 */
export type PersonalQualityFilter = 'all' | 'inspection' | 'ncm' | 'exception'
/** 个人质量事项时间分组。 */
export type PersonalQualityGroupKey = 'overdue' | 'due' | 'open'
/** 个人质量事项状态色语义。 */
export type PersonalQualityTone = 'warn' | 'accent' | 'ok' | 'neutral'

/** 个人质量工作台中的一条待处理事项。 */
export interface PersonalQualityItem {
  readonly id: string
  readonly kind: 'inspection' | 'ncm' | 'exception'
  readonly filter: Exclude<PersonalQualityFilter, 'all'>
  readonly group: PersonalQualityGroupKey
  readonly title: string
  readonly status: string
  readonly statusTone: PersonalQualityTone
  readonly summary: string
  readonly meta: string
  readonly side?: string
  readonly tags: readonly string[]
  /** 当前记录字段完整、可直接打开办理弹窗时为 true。 */
  readonly actionable: boolean
  readonly fields: readonly { readonly label: string; readonly value: string }[]
  readonly promptContext: string
  readonly assistantPrompts: readonly string[]
  readonly record: BusinessRecord
}

/** 个人工作台顶部概览指标。 */
export interface PersonalQualityKpi {
  readonly key: PersonalQualityFilter
  readonly label: string
  readonly value: string
  readonly detail: string
  readonly tone: 'hot' | 'neutral'
}

/** 个人工作台时间分组。 */
export interface PersonalQualityGroup {
  readonly key: PersonalQualityGroupKey
  readonly label: string
  readonly items: readonly PersonalQualityItem[]
}

/** 个人工作台数据状态提示。 */
export interface PersonalQualityNotice {
  readonly key: string
  readonly label: string
  readonly state: 'loading' | 'denied' | 'failure'
}

/** 个人质量工作台完整投影。 */
export interface PersonalQualityWorkbench {
  readonly state: QualityIdentity['state']
  readonly items: readonly PersonalQualityItem[]
  readonly groups: readonly PersonalQualityGroup[]
  readonly kpis: readonly PersonalQualityKpi[]
  readonly counts: Readonly<Record<PersonalQualityFilter, number>>
  readonly notices: readonly PersonalQualityNotice[]
  readonly overdue: number
  readonly due: number
}

const GROUP_ORDER: readonly PersonalQualityGroupKey[] = ['overdue', 'due', 'open']
const GROUP_LABELS: Readonly<Record<PersonalQualityGroupKey, string>> = {
  overdue: '已逾期', due: '七日内到期', open: '待处理',
}
const ENDED = new Set(['closed', 'completed', 'resolved', 'cancelled', 'canceled', 'archived'])
const INSPECTION_PROMPTS = ['汇总我这项检验的待办要点', '核对这项检验关联的异常与不合格'] as const
const NCM_PROMPTS = ['汇总我负责的这项不合格处置进展', '给出下一步跟进建议'] as const
const EXCEPTION_PROMPTS = ['汇总我负责的这项异常原因与整改进展', '给出下一步跟进建议'] as const

function rows(read: QualityRead | undefined): readonly BusinessRecord[] {
  return read?.state === 'ready' ? read.rows : []
}

function sameUser(value: unknown, userId: number): boolean {
  return qualityText(value).trim() === String(userId)
}

function isOpenInspection(row: BusinessRecord): boolean {
  const status = qualityText(row.status).toLowerCase()
  const conclusion = qualityText(row.conclusion).toLowerCase()
  if (status === 'cancelled' || status === 'canceled' || status === 'archived' || status === 'closed' || status === 'resolved') return false
  if (status === 'completed') return conclusion === '' || conclusion === 'pending'
  return true
}

function isOpenIssue(row: BusinessRecord): boolean {
  return !ENDED.has(qualityText(row.status).toLowerCase())
}

function sourceState(read: QualityRead | undefined): 'ready' | 'loading' | 'denied' | 'failure' {
  return read?.state ?? 'loading'
}

function stateLabel(state: 'loading' | 'denied' | 'failure'): string {
  return state === 'denied' ? '权限受限' : state === 'failure' ? '读取失败' : '正在读取'
}

function buildPersonalItem(input: {
  readonly kind: PersonalQualityItem['kind']
  readonly item: QualityListItem
  readonly row: BusinessRecord
  readonly group: PersonalQualityGroupKey
}): PersonalQualityItem {
  const { kind, item, row, group } = input
  const deadline = qualityText(row.deadline) === '' ? undefined : qualityDate(row.deadline)
  const tags = kind === 'inspection' ? ['待我检验'] : ['待我处理']
  const assistantPrompts = kind === 'inspection' ? INSPECTION_PROMPTS : kind === 'ncm' ? NCM_PROMPTS : EXCEPTION_PROMPTS
  return {
    id: `${kind}:${item.id}`,
    kind,
    filter: kind,
    group,
    title: item.title,
    status: item.status,
    statusTone: item.statusTone,
    summary: item.summary,
    meta: item.meta,
    ...(deadline === undefined ? {} : { side: `截止 ${deadline}` }),
    tags,
    actionable: qualityActionView(kind, row).action !== undefined,
    fields: item.fields,
    promptContext: `待办类型：${tags[0]}\n${item.promptContext}`,
    assistantPrompts,
    record: row,
  }
}

function groupOf(deadline: unknown, today: string, end: string): PersonalQualityGroupKey {
  const date = qualityDate(deadline)
  if (date === undefined) return 'open'
  if (date < today) return 'overdue'
  if (date <= end) return 'due'
  return 'open'
}

/**
 * 根据授权快照与当前员工身份生成个人质量待办，不把未分配给本人的记录计入待办。
 * @param snapshot - 质量快照与身份状态。
 * @param t - 质量文案翻译函数。
 * @param now - 当前时间，用于北京时区截止日期判断。
 * @returns 个人质量待办、分组、概览和数据状态提示。
 */
export function personalQualityWorkbench(snapshot: QualitySnapshot | undefined, t: WorkbenchT, now = new Date()): PersonalQualityWorkbench {
  const identity = snapshot?.identity ?? { state: 'loading' }
  const emptyCounts: Record<PersonalQualityFilter, number> = { all: 0, inspection: 0, ncm: 0, exception: 0 }
  if (identity.state !== 'ready') {
    return { state: identity.state, items: [], groups: [], kpis: [], counts: emptyCounts, notices: [], overdue: 0, due: 0 }
  }
  const me = identity.userId
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' }).format(now)
  const end = new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1,
    Number(today.slice(8)) + 7)).toISOString().slice(0, 10)
  const workspace = buildQualityWorkspace(snapshot, t)
  const maps = {
    inspection: new Map(workspace.inspections.map(item => [item.id, item])),
    ncm: new Map(workspace.ncm.map(item => [item.id, item])),
    exception: new Map(workspace.exceptions.map(item => [item.id, item])),
  }
  const items: PersonalQualityItem[] = []
  for (const row of rows(snapshot?.inspections)) {
    if (!sameUser(row.inspector_user_id, me) || !isOpenInspection(row)) continue
    const item = maps.inspection.get(qualityText(row.id))
    if (item !== undefined) items.push(buildPersonalItem({ kind: 'inspection', item, row, group: 'open' }))
  }
  for (const row of rows(snapshot?.['ncm-orders'])) {
    if (!sameUser(row.handler_user_id, me) || !isOpenIssue(row)) continue
    const item = maps.ncm.get(qualityText(row.id))
    if (item !== undefined) items.push(buildPersonalItem({ kind: 'ncm', item, row,
      group: groupOf(row.deadline, today, end) }))
  }
  for (const row of rows(snapshot?.['quality-exceptions'])) {
    if ((!sameUser(row.handler_user_id, me) && !sameUser(row.escalated_to, me)) || !isOpenIssue(row)) continue
    const item = maps.exception.get(qualityText(row.id))
    if (item !== undefined) items.push(buildPersonalItem({ kind: 'exception', item, row,
      group: groupOf(row.deadline, today, end) }))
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
  const counts: Record<PersonalQualityFilter, number> = {
    all: items.length,
    inspection: items.filter(item => item.filter === 'inspection').length,
    ncm: items.filter(item => item.filter === 'ncm').length,
    exception: items.filter(item => item.filter === 'exception').length,
  }
  const states = {
    inspection: sourceState(snapshot?.inspections),
    ncm: sourceState(snapshot?.['ncm-orders']),
    exception: sourceState(snapshot?.['quality-exceptions']),
  }
  const overdue = items.filter(item => item.group === 'overdue').length
  const due = items.filter(item => item.group === 'due').length
  const incomplete = Object.values(states).some(state => state !== 'ready')
  const kpis: PersonalQualityKpi[] = [
    { key: 'all', label: '我的待处理', value: `${counts.all} 项`, tone: overdue > 0 || counts.all > 0 ? 'hot' : 'neutral',
      detail: `${overdue > 0 ? `已逾期 ${overdue} 项 · ` : ''}${due > 0 ? `七日内到期 ${due} 项` : '暂无临期或逾期'}${incomplete ? ' · 部分来源未就绪' : ''}` },
    ...(['inspection', 'ncm', 'exception'] as const).map((key) => {
      const state = states[key]
      const label = key === 'inspection' ? '待我检验' : key === 'ncm' ? '待我处理不合格' : '待我处理异常'
      const detail = key === 'inspection' ? '检验人为本人的未完成记录'
        : key === 'ncm' ? '处理人为本人的未关闭不合格' : '负责人或升级对象为本人的未关闭异常'
      return { key, label, tone: state === 'ready' && counts[key] > 0 ? 'hot' : 'neutral',
        value: state === 'ready' ? `${counts[key]} 项` : '— — —',
        detail: state === 'ready' ? detail : stateLabel(state) } satisfies PersonalQualityKpi
    }),
  ]
  const notices: PersonalQualityNotice[] = []
  const labels: readonly [string, string, 'ready' | 'loading' | 'denied' | 'failure'][] = [
    ['inspections', '检验记录', states.inspection],
    ['ncm-orders', '不合格品单', states.ncm],
    ['quality-exceptions', '质量异常', states.exception],
  ]
  for (const [key, label, state] of labels) {
    if (state !== 'ready') notices.push({ key, label, state })
  }
  return { state: 'ready', items, groups, kpis, counts, notices, overdue, due }
}

/** 将当前个人待办对象与用户问题合并，供质量助手会话使用。 */
export function personalQualityAssistantPrompt(item: PersonalQualityItem, question: string): string {
  return `请基于以下我的质量待办对象回答问题或生成核对摘要。\n${item.promptContext}\n\n问题：${question}`
}
