/** 项目详情字段映射与汇总；纯函数，不依赖网络、React 和文案字面量。 */
import type { ProjectDetailData, ProjectRecord, ProjectResourceData } from './project-detail-model.ts'
import { formatBeijingDateTime } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { ProjectCardData } from './ProjectCardList.tsx'
import type { WorkbenchKey } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { DataStatus } from './project-workbench-model.ts'

/** 可显示的表格单元格。 */
export interface DetailCell { readonly value: string | number | undefined }
/** 可显示的数据行。 */
export interface DetailTableRow { readonly id: string; readonly cells: readonly DetailCell[] }
/** 一页项目详情。 */
export interface ProjectDetailView {
  readonly cost: {
    readonly contract: number | undefined
    readonly budget: number | undefined
    readonly actual: number | undefined
    readonly committed: number | undefined
    readonly forecast: number | undefined
    readonly margin: number | undefined
    readonly marginRate: number | undefined
    readonly laborHours: number | undefined
    readonly rows: readonly DetailTableRow[]
  }
  readonly procurement: { readonly total: number | undefined; readonly rows: readonly DetailTableRow[] }
  readonly progress: {
    readonly currentStage: string
    readonly currentStageKey: WorkbenchKey | undefined
    readonly progressPercent: number | undefined
    readonly total: number | undefined
    readonly rows: readonly DetailTableRow[]
    readonly stages: readonly { readonly name: string; readonly status?: string }[]
  }
  readonly relations: { readonly rows: readonly DetailTableRow[]; readonly customer?: string }
  readonly documents: { readonly total: number | undefined; readonly rows: readonly DetailTableRow[] }
}

/**
 * 按已确认的字段定义确定缺值状态；页面不得自行把未知值当零。
 * @param key - 详情指标文案键。
 * @returns 数据状态：已确认口径缺值、明细暂未提供或暂未开放。
 */
export function detailMissingStatus(key: WorkbenchKey): DataStatus {
  const known = new Set<WorkbenchKey>([
    'prj.detail.contract', 'prj.detail.budget', 'prj.detail.actual', 'prj.detail.margin',
    'prj.detail.purchaseCount', 'prj.detail.documentCount',
  ])
  const absent = new Set<WorkbenchKey>([
    'prj.detail.inTransit', 'prj.detail.savings', 'prj.detail.satisfaction',
    'prj.detail.received', 'prj.detail.receivable', 'prj.detail.overdue',
  ])
  return known.has(key) ? 'ready' : absent.has(key) ? 'not-connected' : 'pending'
}

/** 将读取失败分为权限不足与服务失败，供界面显示业务提示。 */
export function projectResourceErrorKey(resource: ProjectResourceData): WorkbenchKey {
  return resource.status === 401 || resource.status === 403 ? 'prj.detail.denied' : 'prj.detail.unavailable'
}

/** 取后台记录中已核实的字符串或数值字段。 */
export function field(row: ProjectRecord | undefined, ...keys: readonly string[]): string | number | undefined {
  for (const key of keys) {
    const value = row?.[key]
    if (typeof value === 'number' && Number.isFinite(value)) return value
    if (typeof value === 'string' && value.trim() !== '') return value
  }
  return undefined
}

/** 仅接收后端确实返回的记录数组。 */
export function items(data: ProjectRecord | undefined): readonly ProjectRecord[] {
  return Array.isArray(data?.items) ? data.items.filter((value): value is ProjectRecord =>
    typeof value === 'object' && value !== null && !Array.isArray(value)) : []
}

function number(value: string | number | undefined): number | undefined {
  return typeof value === 'number' ? value : undefined
}

function row(id: string, ...values: (string | number | undefined)[]): DetailTableRow {
  return { id, cells: values.map(value => ({ value })) }
}

/** 仅使用后台明确给出的列表总数。 */
function total(data: ProjectRecord | undefined): number | undefined {
  const value = data?.total
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : undefined
}

/** 带时区时间戳转北京时间；纯业务日期及无时区值保留原文。 */
function displayTime(value: string | number | undefined): string | number | undefined {
  return typeof value === 'string' ? formatBeijingDateTime(value) ?? value : value
}

const stageKeys: Readonly<Record<string, WorkbenchKey>> = {
  initiation: 'prj.stage.initiation', planning: 'prj.stage.planning', design: 'prj.stage.design',
  execution: 'prj.stage.execution', monitoring: 'prj.stage.monitoring',
  acceptance: 'prj.stage.acceptance', closure: 'prj.stage.closure',
}

/** 从已选项目和各资源生成五页共享的展示值；缺字段始终保留空值。 */
export function projectDetailView(card: ProjectCardData, detail: ProjectDetailData): ProjectDetailView {
  const budgetData = detail.budgets.data
  const finance = detail['finance-summary'].data
  const summary = budgetData?.summary && typeof budgetData.summary === 'object' && !Array.isArray(budgetData.summary)
    ? budgetData.summary as ProjectRecord : undefined
  const budgetRows = items(budgetData).map((entry, index) => row(`budget-${index}`,
    field(entry, 'category_name', 'cost_type', 'name'), field(entry, 'budget_amount', 'budget'),
    field(entry, 'actual_amount', 'actual_cost'), field(entry, 'committed_amount', 'committed_cost'),
    field(entry, 'forecast_amount', 'forecast_cost')))
  const purchaseRows = items(detail['purchase-orders'].data).map((entry, index) => row(`purchase-${index}`,
    field(entry, 'code'), field(entry, 'remark'),
    field(entry, 'supplier_name'), field(entry, 'total_amount'),
    field(entry, 'promised_date'), field(entry, 'status')))
  const milestoneRows = items(detail.milestones.data).map((entry, index) => row(`milestone-${index}`,
    field(entry, 'name'), field(entry, 'plan_date'), field(entry, 'owner_name'),
    field(entry, 'deliverables'), field(entry, 'status')))
  const gateRows = items(detail.gates.data).map((entry, index) => row(`gate-${index}`,
    field(entry, 'name', 'gate_name'), field(entry, 'plan_date'), field(entry, 'owner_name'),
    field(entry, 'criteria', 'description'), field(entry, 'status')))
  const stakeholderRows = items(detail.stakeholders.data).map((entry, index) => row(`stakeholder-${index}`,
    field(entry, 'name'), field(entry, 'role', 'position'), field(entry, 'organization', 'company_name'),
    field(entry, 'responsibility', 'remark')))
  const documentRows = [...items(detail.documents.data), ...items(detail.reports.data)]
    .map((entry, index) => row(`document-${index}`, field(entry, 'name', 'title'),
      field(entry, 'document_type', 'report_type', 'type'), field(entry, 'status'),
      displayTime(field(entry, 'updated_at', 'created_at'))))
  const documentTotal = total(detail.documents.data)
  const reportTotal = total(detail.reports.data)
  return {
    cost: {
      contract: number(field(finance, 'contract_amount')) ?? card.contractAmount,
      budget: number(field(summary, 'budget_total')) ?? card.budgetTotal ?? card.budgetAmount,
      actual: number(field(summary, 'actual_total')) ?? number(field(finance, 'actual_cost')) ?? card.actualTotal,
      committed: number(field(summary, 'committed_total')),
      forecast: number(field(summary, 'forecast_total')),
      margin: number(field(finance, 'gross_margin')),
      marginRate: number(field(finance, 'gross_margin_rate')),
      laborHours: number(field(finance, 'labor_hours')) ?? card.laborHours,
      rows: budgetRows,
    },
    procurement: { total: total(detail['purchase-orders'].data), rows: purchaseRows },
    progress: { currentStage: card.stage, currentStageKey: stageKeys[card.stage],
      progressPercent: card.progressPercent, total: total(detail.milestones.data),
      rows: milestoneRows.length > 0 ? milestoneRows : gateRows,
      stages: (milestoneRows.length > 0 ? items(detail.milestones.data) : items(detail.gates.data))
        .map(entry => ({ name: String(field(entry, 'name', 'gate_name') ?? ''), status: String(field(entry, 'status') ?? '') }))
        .filter(stage => stage.name !== '') },
    relations: { rows: stakeholderRows },
    documents: { total: documentTotal === undefined || reportTotal === undefined ? undefined : documentTotal + reportTotal,
      rows: documentRows },
  }
}

/** 对当前已加载的列表排序，保留原始行顺序与数据对象。 */
export function sortDetailRows(rows: readonly DetailTableRow[], column: number, descending: boolean): readonly DetailTableRow[] {
  const direction = descending ? -1 : 1
  return [...rows].sort((a, b) => direction * String(a.cells[column]?.value ?? '').localeCompare(
    String(b.cells[column]?.value ?? ''), 'zh-CN', { numeric: true }))
}
