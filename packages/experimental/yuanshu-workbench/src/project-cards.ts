/** 项目管理分区（project-operations）的结构化项目卡数据：从少仕项目 REST 契约聚合预算、成本、工时与里程碑。
 * 仅做读取与数值汇总，不做展示翻译；任一子资源失败只降级对应字段，不让整批卡片失败。 */
import { field } from './business-forms/model.ts'

/** 项目卡契约：字段与后台 /api/v1/apps/shaoshi/projects 系列响应对齐，数值原样透传。 */
export interface ProjectCard {
  readonly code: string
  readonly name: string
  readonly stage: string
  readonly status: string
  readonly priority?: string
  readonly riskLevel?: string
  readonly managerName?: string
  readonly startDate?: string
  /** 计划交付时间：项目档案的 end_date。 */
  readonly endDate?: string
  readonly budgetAmount?: number
  readonly contractAmount?: number
  readonly progressPercent?: number
  /** 预算与成本执行（来自预算汇总：预算总额与已发生成本）。 */
  readonly budgetTotal?: number
  readonly actualTotal?: number
  /** 累计工时与工时成本（来自工时汇总）。 */
  readonly laborHours?: number
  readonly laborCost?: number
  readonly milestoneTotal?: number
  readonly milestoneDone?: number
  /** 逾期节点数：计划日期已过且未完成的里程碑。 */
  readonly overdueMilestones?: number
  /** 下一阶段节点：按计划日期最早且未完成的里程碑。 */
  readonly nextMilestone?: { readonly name: string; readonly planDate?: string }
}

/** 顶端 KPI 统计带的聚合指标：全部由项目卡汇总，不额外请求后台。 */
export interface ProjectMetrics {
  readonly total: number
  readonly active: number
  readonly closure: number
  readonly completed: number
  readonly budgetTotal: number
  readonly actualTotal: number
  readonly riskHigh: number
  readonly riskMedium: number
  readonly avgProgress: number
  readonly milestoneDone: number
  readonly milestoneTotal: number
  readonly overdueMilestones: number
  readonly overdueProjects: number
  /** 全部项目中最临近的未完成节点。 */
  readonly nextNode?: { readonly name: string; readonly planDate: string; readonly project: string }
  readonly laborHours: number
  readonly laborCost: number
  readonly contractTotal: number
  readonly avgBudget: number
}

/** 项目列表单页上限：控制宿主聚合的下游请求数量。 */
const PROJECT_LIMIT = 20
/** 工时明细单页上限：超出部分不计入汇总，页面以汇总口径展示已读到的工时。 */
const LABOR_PAGE_SIZE = 200

function record(value: unknown): Record<string, unknown> | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined
}

function text(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() !== '' ? value : undefined
}

function number(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined
}

/** 条件展开的可选字段：只在值存在时携带键，避免把 undefined 写进响应。 */
function pick<T>(value: T | undefined, build: (value: T) => Partial<ProjectCard>): Partial<ProjectCard> {
  return value === undefined ? {} : build(value)
}

/** 读取后台通用响应并取出 data 字段；非 2xx 或解析失败返回 undefined。 */
async function readData(url: string, headers: Readonly<Record<string, string>>, signal: AbortSignal): Promise<unknown> {
  try {
    const response = await fetch(url, { headers: { ...headers, accept: 'application/json' }, redirect: 'error', signal })
    if (!response.ok) return undefined
    return await field(await response.json(), 'data')
  } catch {
    return undefined
  }
}

/** 解析里程碑列表为下一节点、完成计数与逾期计数：按 plan_date 升序，首个未完成项即下一节点。 */
function milestoneFacts(items: readonly Record<string, unknown>[], today: string): Partial<ProjectCard> {
  const dated = items
    .map((item) => {
      const name = text(field(item, 'name'))
      const planDate = text(field(item, 'plan_date'))
      const status = text(field(item, 'status'))
      if (name === undefined) return undefined
      return {
        name,
        ...(planDate === undefined ? {} : { planDate }),
        ...(status === undefined ? {} : { status }),
      }
    })
    .filter((item): item is { name: string; planDate?: string; status?: string } => item !== undefined)
    .sort((a, b) => (a.planDate ?? '').localeCompare(b.planDate ?? ''))
  const next = dated.find(item => item.status !== 'completed')
  // 逾期：计划日期早于今天且仍未完成。
  const overdue = dated.filter(item => item.status !== 'completed' && item.planDate !== undefined && item.planDate < today).length
  return {
    ...(dated.length === 0 ? {} : { milestoneTotal: dated.length, milestoneDone: dated.filter(item => item.status === 'completed').length }),
    ...(overdue === 0 ? {} : { overdueMilestones: overdue }),
    ...(next === undefined ? {} : {
      nextMilestone: { name: next.name, ...(next.planDate === undefined ? {} : { planDate: next.planDate }) },
    }),
  }
}

/** 读取单个项目的预算汇总、工时汇总与里程碑；任一子资源失败对应字段留空。 */
async function loadCardFacts(
  api: string,
  code: string,
  headers: Readonly<Record<string, string>>,
  signal: AbortSignal,
): Promise<Partial<ProjectCard>> {
  const path = `${api}/api/v1/apps/shaoshi/projects/${encodeURIComponent(code)}`
  const [budgets, labor, milestones] = await Promise.all([
    readData(`${path}/budgets`, headers, signal),
    readData(`${path}/labor-hours?page=1&page_size=${LABOR_PAGE_SIZE}`, headers, signal),
    readData(`${path}/milestones`, headers, signal),
  ])
  const budgetSummary = record(record(budgets)?.summary)
  const laborSummary = record(record(labor)?.summary)
  const milestoneItems = record(milestones)?.items
  const today = new Date().toISOString().slice(0, 10)
  return {
    ...pick(number(budgetSummary?.budget_total), value => ({ budgetTotal: value })),
    ...pick(number(budgetSummary?.actual_total), value => ({ actualTotal: value })),
    ...pick(number(laborSummary?.page_hours), value => ({ laborHours: value })),
    ...pick(number(laborSummary?.page_cost), value => ({ laborCost: value })),
    ...(Array.isArray(milestoneItems)
      ? milestoneFacts(milestoneItems.flatMap((entry) => {
        const row = record(entry)
        return row === undefined ? [] : [row]
      }), today)
      : {}),
  }
}

/** 读取项目总数（项目列表的 total 字段，单条请求，供徽标轻量统计）；失败返回 undefined。 */
export async function loadProjectTotal(
  api: string,
  headers: Readonly<Record<string, string>>,
  signal: AbortSignal,
): Promise<number | undefined> {
  const data = await readData(`${api}/api/v1/apps/shaoshi/projects?page=1&page_size=1`, headers, signal)
  return number(record(data)?.total)
}

/** 聚合项目卡：项目档案（列表第一页）+ 每项目的预算/工时/里程碑汇总。
 * 项目列表接口失败时返回 undefined，客户端回退为 MCP 投影的名称状态行。 */
export async function loadProjectCards(
  api: string,
  headers: Readonly<Record<string, string>>,
  signal: AbortSignal,
  limit = PROJECT_LIMIT,
  includeFacts = true,
): Promise<readonly ProjectCard[] | undefined> {
  const data = await readData(`${api}/api/v1/apps/shaoshi/projects?page=1&page_size=${limit}`, headers, signal)
  const items = record(data)?.items
  if (!Array.isArray(items)) return undefined
  // 项目档案与子资源汇总并行读取：每个项目的三个子资源内部已并行，项目间再并行一次。
  const rows = items.slice(0, limit).flatMap((entry) => {
    const row = record(entry)
    const code = text(row?.code)
    const name = text(row?.name)
    const stage = text(row?.stage)
    const status = text(row?.status)
    return row === undefined || code === undefined || name === undefined || stage === undefined || status === undefined
      ? []
      : [{ row, code, name, stage, status }]
  })
  const facts = includeFacts ? await Promise.all(rows.map(({ code }) => loadCardFacts(api, code, headers, signal))) : []
  return rows.map(({ row, code, name, stage, status }, index) => ({
    code,
    name,
    stage,
    status,
    ...pick(text(row.priority), priority => ({ priority })),
    ...pick(text(row.risk_level), riskLevel => ({ riskLevel })),
    ...pick(text(row.manager_name), managerName => ({ managerName })),
    ...pick(text(row.start_date), startDate => ({ startDate })),
    ...pick(text(row.end_date), endDate => ({ endDate })),
    ...pick(number(row.budget_amount), budgetAmount => ({ budgetAmount })),
    ...pick(number(row.contract_amount), contractAmount => ({ contractAmount })),
    ...pick(number(row.progress_percent), progressPercent => ({ progressPercent })),
    ...facts[index],
  }))
}

/** 汇总顶端 KPI 统计带指标：全部来自已聚合的项目卡，不额外请求后台。
 * 趋势类指标（环比等）需要后台历史快照，当前契约没有，因此不做编造。 */
export function summarizeProjectMetrics(cards: readonly ProjectCard[]): ProjectMetrics | undefined {
  if (cards.length === 0) return undefined
  const sum = (values: readonly (number | undefined)[]): number =>
    values.reduce<number>((total, value) => total + (value ?? 0), 0)
  const withProgress = cards.filter(card => card.progressPercent !== undefined)
  const nextCandidates = cards
    .filter(card => card.nextMilestone?.planDate !== undefined)
    .sort((a, b) => (a.nextMilestone?.planDate ?? '').localeCompare(b.nextMilestone?.planDate ?? ''))
  const nextCard = nextCandidates[0]
  const budgetTotal = sum(cards.map(card => card.budgetTotal))
  return {
    total: cards.length,
    active: cards.filter(card => card.status === 'active').length,
    closure: cards.filter(card => card.stage === 'closure').length,
    completed: cards.filter(card => card.status === 'completed').length,
    budgetTotal,
    actualTotal: sum(cards.map(card => card.actualTotal)),
    riskHigh: cards.filter(card => card.riskLevel === 'high').length,
    riskMedium: cards.filter(card => card.riskLevel === 'medium').length,
    avgProgress: withProgress.length === 0 ? 0
      : Math.round(withProgress.reduce((total, card) => total + (card.progressPercent ?? 0), 0) / withProgress.length),
    milestoneDone: sum(cards.map(card => card.milestoneDone)),
    milestoneTotal: sum(cards.map(card => card.milestoneTotal)),
    overdueMilestones: sum(cards.map(card => card.overdueMilestones)),
    overdueProjects: cards.filter(card => (card.overdueMilestones ?? 0) > 0).length,
    ...(nextCard === undefined || nextCard.nextMilestone?.planDate === undefined ? {} : {
      nextNode: {
        name: nextCard.nextMilestone.name,
        planDate: nextCard.nextMilestone.planDate,
        project: nextCard.name,
      },
    }),
    laborHours: sum(cards.map(card => card.laborHours)),
    laborCost: sum(cards.map(card => card.laborCost)),
    contractTotal: sum(cards.map(card => card.contractAmount)),
    avgBudget: budgetTotal === 0 ? 0 : Math.round(budgetTotal / cards.length),
  }
}
