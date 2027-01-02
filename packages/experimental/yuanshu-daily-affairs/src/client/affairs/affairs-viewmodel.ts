/** 常用办理视图模型：权限能力判断、申请列表与公告行的纯函数映射，不做 I/O。 */
import {
  accessAllows,
  businessObject,
  type PersonalAccess,
} from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type {
  AffairsCard,
  ApplicationRow,
  ExpenseListResult,
  NoticeRow,
} from './affairs-model.ts'

/** 后台已定义的单据状态中文含义；未知值不猜含义。 */
const STATUS_LABELS: Readonly<Record<string, string>> = {
  draft: '草稿',
  pending: '待审批',
  submitted: '已提交',
  approved: '已通过',
  rejected: '已驳回',
  cancelled: '已取消',
  canceled: '已取消',
  completed: '已完成',
  confirmed: '已确认',
  paid: '已付款',
  closed: '已关闭',
}

/** 请购与报销办理所需的后台权限编码。 */
export const AFFAIRS_PERMISSIONS = {
  requisitionList: 'shaoshi.business.procurement.requisitions:list',
  requisitionCreate: 'shaoshi.business.procurement.requisitions:create',
  expenseList: 'shaoshi.business.finance.payments:list',
  expenseCreate: 'shaoshi.business.finance.payments:create',
  expenseUpdate: 'shaoshi.business.finance.payments:update',
} as const

function text(record: Readonly<Record<string, unknown>>, key: string): string {
  const value = record[key]
  return typeof value === 'string' || typeof value === 'number' ? String(value).trim() : ''
}

function dateText(value: string): string {
  return value === '' ? '—' : value.slice(0, 10)
}

function personText(value: string): string {
  return value === '' ? '未登记' : `#${value}`
}

/**
 * 将接口状态值转换为中文含义。
 * @param raw - 后台返回的原始状态值。
 * @returns 已定义状态的中文含义；未知或空值返回「状态待核实」。
 */
export function statusLabel(raw: string): string {
  return STATUS_LABELS[raw.toLowerCase()] ?? '状态待核实'
}

/**
 * 提取列表接口返回的记录数组；兼容数组、`items` 与 `list` 三种容器。
 * @param data - 数据层返回的 data 字段。
 * @returns 记录数组；无法识别时返回空数组。
 */
export function extractRows(data: unknown): readonly Readonly<Record<string, unknown>>[] {
  let rows: readonly unknown[] = []
  if (Array.isArray(data)) rows = data
  else if (businessObject(data)) {
    if (Array.isArray(data.items)) rows = data.items
    else if (Array.isArray(data.list)) rows = data.list
  }
  return rows.filter((item): item is Readonly<Record<string, unknown>> => businessObject(item))
}

function matchesOwner(record: Readonly<Record<string, unknown>>, currentUserId: number, keys: readonly string[]): boolean {
  return keys.some((key) => {
    const value = record[key]
    if (typeof value === 'number') return value === currentUserId
    if (typeof value === 'string') return value === String(currentUserId)
    return false
  })
}

/**
 * 映射本人请购单列表；按申请人字段筛选当前员工。
 * @param data - 请购列表接口 data。
 * @param currentUserId - 当前员工数字标识。
 * @returns 本人请购单展示行。
 */
export function parseMyRequisitions(data: unknown, currentUserId: number): readonly ApplicationRow[] {
  return extractRows(data)
    .filter(record => matchesOwner(record, currentUserId, ['applicant_user_id']))
    .map((record) => {
      const id = text(record, 'id')
      const code = text(record, 'code') || text(record, 'requisition_no') || `请购单 #${id}`
      const statusRaw = text(record, 'status')
      const purpose = text(record, 'purpose')
      return {
        id,
        title: code,
        status: statusLabel(statusRaw),
        statusRaw,
        summary: `用途：${purpose === '' ? '—' : purpose} · 需求日期：${dateText(text(record, 'required_date'))}`,
        meta: `申请人：${personText(text(record, 'applicant_user_id'))} · 创建：${dateText(text(record, 'created_at'))}`,
      }
    })
}

/** 报销单归属字段候选；接口未声明列表字段类型，只有命中其一才可确认属于本人。 */
const EXPENSE_OWNER_KEYS = ['applicant_user_id', 'created_by', 'user_id', 'owner_user_id'] as const

/**
 * 映射本人报销单列表；没有任何归属字段时明确返回 ownershipKnown=false。
 * @param data - 报销单列表接口 data。
 * @param currentUserId - 当前员工数字标识。
 * @returns 本人报销单展示行与归属字段是否可判定。
 */
export function parseMyExpenseReports(data: unknown, currentUserId: number): ExpenseListResult {
  const records = extractRows(data)
  const ownershipKnown = records.some(record => EXPENSE_OWNER_KEYS.some(key => record[key] !== undefined))
  if (!ownershipKnown) return { rows: [], ownershipKnown: false }
  const rows = records
    .filter(record => matchesOwner(record, currentUserId, EXPENSE_OWNER_KEYS))
    .map((record) => {
      const id = text(record, 'id')
      const code = text(record, 'report_no') || `报销单 #${id}`
      const statusRaw = text(record, 'status')
      const reason = text(record, 'reason')
      return {
        id,
        title: code,
        status: statusLabel(statusRaw),
        statusRaw,
        summary: `事由：${reason === '' ? '—' : reason} · 费用日期：${dateText(text(record, 'expense_date'))}`,
        meta: `币种：${text(record, 'currency') || '—'} · 创建：${dateText(text(record, 'created_at'))}`,
      }
    })
  return { rows, ownershipKnown: true }
}

/**
 * 映射生效公告列表；兼容统一响应信封与直接数组。
 * @param data - 公告接口返回数据。
 * @returns 公告展示行。
 */
export function parseNotices(data: unknown): readonly NoticeRow[] {
  const payload = businessObject(data) && 'data' in data ? data.data : data
  const list = Array.isArray(payload) ? payload : []
  return list.filter((item): item is Readonly<Record<string, unknown>> => businessObject(item))
    .map((item) => {
      const start = text(item, 'start_time')
      const end = text(item, 'end_time')
      let range = '生效时间未登记'
      if (start !== '' || end !== '') {
        const from = start === '' ? '不限' : start
        const to = end === '' ? '不限' : end
        range = `${from} 至 ${to}`
      }
      return {
        id: text(item, 'id'),
        title: text(item, 'title'),
        content: text(item, 'content'),
        effectiveRange: range,
        creator: text(item, 'creator'),
      }
    })
    .filter(item => item.id !== '' && item.title !== '')
}

/**
 * 依据当前员工权限构建三张常用办理卡片。
 * @param access - 当前员工身份与权限状态。
 * @returns 请购、报销、请假卡片模型。
 */
export function buildAffairsCards(access: PersonalAccess | undefined): readonly AffairsCard[] {
  const capabilityOf = (permission: string): 'available' | 'denied' =>
    accessAllows(access, permission) ? 'available' : 'denied'
  const requisition = capabilityOf(AFFAIRS_PERMISSIONS.requisitionCreate)
  const expense = capabilityOf(AFFAIRS_PERMISSIONS.expenseCreate)
  return [
    {
      kind: 'requisition',
      title: '请购申请',
      description: '提交请购申请并查看本人请购单进度，无需安装采购工作台。',
      capability: requisition,
      statusText: requisition === 'available' ? '可发起申请' : '当前账号未开通请购申请权限',
      actionLabel: '发起请购',
    },
    {
      kind: 'expense',
      title: '报销申请',
      description: '提交费用报销单与费用明细，并查看本人报销单进度。',
      capability: expense,
      statusText: expense === 'available' ? '可发起申请' : '当前账号未开通报销申请权限',
      actionLabel: '发起报销',
    },
    {
      kind: 'leave',
      title: '请假申请',
      description: '提交请假申请并查看审批进度。',
      capability: 'not-connected',
      statusText: '后台尚未提供通用请假申请接口',
      actionLabel: '发起请假',
    },
  ]
}
