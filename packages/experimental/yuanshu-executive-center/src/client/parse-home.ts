/**
 * 经营工作台工作台投影解析：岗位简报、决策队列、风险任务、项目运营与财务组合。
 *
 * 只做字段校验与缺省保留，不生成展示文案，也不把非法响应伪装成成功。
 */
import type {
  RawApprovalTask,
  RawApprovals,
  RawAssistant,
  RawFinanceSnapshot,
  RawHomeRows,
  RawProjectCard,
  RawProjectMetrics,
  RawProjectOperations,
  RawWorkItem,
} from './model.ts'
import { optionalNumber, record, text } from './parse-utils.ts'

/** 解析宿主 home 接口的行投影。 */
export function parseHomeRows(body: unknown): RawHomeRows | undefined {
  const root = record(body)
  if (root === undefined) return undefined
  const rows: { readonly title: string; readonly detail: string }[] = []
  if (Array.isArray(root.rows)) {
    for (const entry of root.rows) {
      const row = record(entry)
      const title = text(row?.title)
      if (row === undefined || title === undefined) continue
      rows.push({ title, detail: typeof row.detail === 'string' ? row.detail : '' })
    }
  }
  return { name: typeof root.name === 'string' ? root.name : '', rows }
}

/** 解析单条风险或任务项；字段缺失时保留空值。 */
function parseWorkItem(entry: unknown): RawWorkItem | undefined {
  const row = record(entry)
  if (row === undefined) return undefined
  const kind = row.kind
  const id = row.id
  const title = text(row.title)
  if ((kind !== 'risk' && kind !== 'task') || typeof id !== 'number' || !Number.isSafeInteger(id) || id <= 0 || title === undefined) {
    return undefined
  }
  const item: {
    kind: 'risk' | 'task'
    id: number
    title: string
    code?: string
    project?: string
    owner?: string
    deadline?: string
    status?: string
  } = { kind, id, title }
  for (const key of ['code', 'project', 'owner', 'deadline', 'status'] as const) {
    const value = text(row[key])
    if (value !== undefined) item[key] = value
  }
  return item
}

/** 解析宿主工作台风险与任务投影。 */
export function parseAssistant(body: unknown): RawAssistant | undefined {
  const root = record(body)
  if (root === undefined) return undefined
  const items: RawWorkItem[] = []
  if (Array.isArray(root.items)) {
    for (const entry of root.items) {
      const item = parseWorkItem(entry)
      if (item !== undefined) items.push(item)
    }
  }
  return { name: typeof root.name === 'string' ? root.name : '', items }
}

/** 解析单个项目卡；只保留合法字段。 */
function parseProjectCard(entry: unknown): RawProjectCard | undefined {
  const row = record(entry)
  if (row === undefined) return undefined
  const code = text(row.code)
  const name = text(row.name)
  if (code === undefined || name === undefined) return undefined
  const card: {
    code: string
    name: string
    stage?: string
    status?: string
    priority?: string
    riskLevel?: string
    managerName?: string
    startDate?: string
    endDate?: string
    budgetAmount?: number
    contractAmount?: number
    progressPercent?: number
    budgetTotal?: number
    actualTotal?: number
    laborHours?: number
    laborCost?: number
    milestoneTotal?: number
    milestoneDone?: number
    overdueMilestones?: number
    nextMilestone?: { name: string; planDate?: string }
  } = { code, name }
  for (const key of ['stage', 'status', 'priority', 'riskLevel', 'managerName', 'startDate', 'endDate'] as const) {
    const value = text(row[key])
    if (value !== undefined) card[key] = value
  }
  for (const key of ['budgetAmount', 'contractAmount', 'progressPercent', 'budgetTotal', 'actualTotal',
    'laborHours', 'laborCost', 'milestoneTotal', 'milestoneDone', 'overdueMilestones'] as const) {
    const integer = key === 'milestoneTotal' || key === 'milestoneDone' || key === 'overdueMilestones'
    const value = optionalNumber(row, key, integer)
    if (value !== undefined) card[key] = value
  }
  const next = record(row.nextMilestone)
  const nextName = text(next?.name)
  if (nextName !== undefined) {
    const planDate = text(next?.planDate)
    card.nextMilestone = { name: nextName, ...(planDate === undefined ? {} : { planDate }) }
  }
  return card
}

/** 解析项目运营聚合指标；没有任何有效字段时返回 undefined。 */
function parseProjectMetrics(value: unknown): RawProjectMetrics | undefined {
  const row = record(value)
  if (row === undefined) return undefined
  const metrics: {
    total?: number
    active?: number
    closure?: number
    completed?: number
    budgetTotal?: number
    actualTotal?: number
    riskHigh?: number
    riskMedium?: number
    avgProgress?: number
    milestoneDone?: number
    milestoneTotal?: number
    overdueMilestones?: number
    overdueProjects?: number
    laborHours?: number
    laborCost?: number
    contractTotal?: number
    avgBudget?: number
    nextNode?: { name: string; planDate: string; project: string }
  } = {}
  for (const key of ['total', 'active', 'closure', 'completed', 'riskHigh', 'riskMedium', 'milestoneDone',
    'milestoneTotal', 'overdueMilestones', 'overdueProjects'] as const) {
    const value = optionalNumber(row, key, true)
    if (value !== undefined) metrics[key] = value
  }
  for (const key of ['budgetTotal', 'actualTotal', 'avgProgress', 'laborHours', 'laborCost', 'contractTotal', 'avgBudget'] as const) {
    const value = optionalNumber(row, key)
    if (value !== undefined) metrics[key] = value
  }
  const next = record(row.nextNode)
  const name = text(next?.name)
  const planDate = text(next?.planDate)
  const project = text(next?.project)
  if (name !== undefined && planDate !== undefined && project !== undefined) {
    metrics.nextNode = { name, planDate, project }
  }
  return Object.keys(metrics).length > 0 ? metrics : undefined
}

/** 解析项目运营分区投影。 */
export function parseProjectOperations(body: unknown): RawProjectOperations | undefined {
  const root = record(body)
  if (root === undefined) return undefined
  const projects: RawProjectCard[] = []
  if (Array.isArray(root.projects)) {
    for (const entry of root.projects) {
      const card = parseProjectCard(entry)
      if (card !== undefined) projects.push(card)
    }
  }
  const metrics = parseProjectMetrics(root.metrics)
  return {
    name: typeof root.name === 'string' ? root.name : '',
    ...(Array.isArray(root.projects) ? { projects } : {}),
    ...(metrics === undefined ? {} : { metrics }),
  }
}

/** 解析 DAG 审批任务或人工任务响应；只保留未完成任务，缺字段不补造。 */
export function parseApprovalTasks(body: unknown, kind: RawApprovalTask['kind']): RawApprovals | undefined {
  const root = record(body)
  const data = record(root?.data)
  if (data === undefined || !Array.isArray(data.items)) return undefined
  const items: RawApprovalTask[] = []
  for (const entry of data.items) {
    const row = record(entry)
    if (row === undefined) continue
    const id = optionalNumber(row, 'id', true)
    if (id === undefined) continue
    const completed = row.CompletedAt ?? row.completed_at
    if (completed !== null && completed !== undefined && completed !== '') continue
    const title = text(kind === 'human' ? row.question : row.title) ?? text(row.node_label) ?? text(row.execution_id)
    if (title === undefined) continue
    const item: {
      kind: RawApprovalTask['kind']
      id: number
      title: string
      nodeLabel?: string
      executionId?: string
      status?: string
      createdAt?: string
      expiresAt?: string
      approver?: string
    } = { kind, id, title }
    const nodeLabel = text(row.node_label)
    const executionId = text(row.execution_id)
    const status = text(row.status)
    const createdAt = text(row.CreatedAt) ?? text(row.created_at)
    const expiresAt = text(row.expires_at) ?? text(row.expiresAt)
    const approver = text(row.approver)
    if (nodeLabel !== undefined) item.nodeLabel = nodeLabel
    if (executionId !== undefined) item.executionId = executionId
    if (status !== undefined) item.status = status
    if (createdAt !== undefined) item.createdAt = createdAt
    if (expiresAt !== undefined) item.expiresAt = expiresAt
    if (approver !== undefined) item.approver = approver
    items.push(item)
  }
  return { items }
}

/** 解析财务项目组合快照；缺少核心 projectCount 时视为非法响应。 */
export function parseFinance(body: unknown): RawFinanceSnapshot | undefined {
  const root = record(body)
  const finance = record(root?.finance)
  if (finance === undefined) return undefined
  const projectCount = optionalNumber(finance, 'projectCount', true)
  if (projectCount === undefined) return undefined
  const snapshot: {
    projectCount: number
    activeProjects?: number
    completedProjects?: number
    budgetTotal?: number
    contractAmount?: number
    actualCost?: number
    grossMargin?: number
    paidTotal?: number
    grossMarginRate?: number
    committedTotal?: number
    forecastTotal?: number
    invoicedTotal?: number
    laborHours?: number
  } = { projectCount }
  for (const key of ['activeProjects', 'completedProjects'] as const) {
    const value = optionalNumber(finance, key, true)
    if (value !== undefined) snapshot[key] = value
  }
  for (const key of ['budgetTotal', 'contractAmount', 'actualCost', 'grossMargin', 'paidTotal',
    'grossMarginRate', 'committedTotal', 'forecastTotal', 'invoicedTotal', 'laborHours'] as const) {
    const value = optionalNumber(finance, key)
    if (value !== undefined) snapshot[key] = value
  }
  return snapshot
}
