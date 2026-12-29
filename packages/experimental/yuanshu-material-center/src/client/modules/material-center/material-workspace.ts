/** 物资业务台账投影：把授权记录整理成列表卡片与详情字段，不持有 React 或网络状态。 */
import type { WorkbenchT } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { BusinessRecord } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { MaterialRead, MaterialSnapshot, MaterialStage } from './model.ts'
import { materialDate, materialNumber, materialText } from './selectors.ts'
import { materialStatus, materialValue } from './presentation.ts'

/** 物资台账中的单个中文标签字段。 */
export interface MaterialField { readonly label: string; readonly value: string }

/** 列表卡片与详情的只读投影；保留原始记录用于判断可执行动作。 */
export interface MaterialListItem {
  readonly id: string
  readonly title: string
  readonly status: string
  readonly statusValue: string
  readonly statusTone: 'accent' | 'warn' | 'ok' | 'neutral'
  readonly summary: string
  readonly meta: string
  readonly side?: string
  readonly stage?: MaterialStage
  readonly fields: readonly MaterialField[]
  readonly searchText: string
  readonly promptContext: string
  readonly record: BusinessRecord
}

/** 库存台账、物料档案、到货与盘点四个页签所需的列表数据。 */
export interface MaterialWorkspace {
  readonly materials: readonly MaterialListItem[]
  readonly inventory: readonly MaterialListItem[]
  readonly arrivals: readonly MaterialListItem[]
  readonly stockChecks: readonly MaterialListItem[]
}

function rows(read: MaterialRead | undefined): readonly BusinessRecord[] {
  return read?.state === 'ready' ? read.rows : []
}

function dateText(value: unknown): string {
  const text = materialText(value)
  if (text === '') return '—'
  const date = materialDate(value)
  if (date === undefined) return text
  return text.length === 10 ? date : new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai', year: 'numeric',
    month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(text))
}

function countText(value: unknown): string {
  const number = materialNumber(value)
  return number === undefined ? '—' : materialValue(number)
}

function textOrDash(value: unknown): string {
  const text = materialText(value)
  return text === '' ? '—' : text
}

function toneOf(raw: string, fallback: MaterialListItem['statusTone'] = 'neutral'): MaterialListItem['statusTone'] {
  const value = raw.toLowerCase()
  if (['completed', 'closed', 'received', 'active', 'enabled', 'approved', 'qualified'].includes(value)) return 'ok'
  if (['pending', 'draft', 'in_progress', 'processing', 'cancelled', 'rejected', 'failed'].includes(value)) return 'warn'
  return raw === '' ? fallback : 'accent'
}

function buildItem(input: {
  readonly id: string
  readonly title: string
  readonly statusRaw: string
  readonly status: string
  readonly tone: MaterialListItem['statusTone']
  readonly summary: string
  readonly meta: string
  readonly side?: string | undefined
  readonly stage?: MaterialStage | undefined
  readonly fields: readonly MaterialField[]
  readonly record: BusinessRecord
}): MaterialListItem {
  const fields = input.fields.filter(field => field.value !== '')
  const searchText = [input.title, input.summary, input.meta, input.status, ...fields.map(field => `${field.label}:${field.value}`)]
    .join(' ').toLowerCase()
  const promptContext = `对象类型：${input.title}\n状态=${input.status}\n${fields.map(field => `${field.label}=${field.value}`).join('；')}`
  return {
    id: input.id, title: input.title, status: input.status, statusValue: input.statusRaw,
    statusTone: input.tone, summary: input.summary, meta: input.meta,
    ...(input.side === undefined ? {} : { side: input.side }),
    ...(input.stage === undefined ? {} : { stage: input.stage }),
    fields, searchText, promptContext, record: input.record,
  }
}

function materialItems(snapshot: MaterialSnapshot | undefined, t: WorkbenchT): readonly MaterialListItem[] {
  const categories = new Map(rows(snapshot?.['material-categories']).map(row => [materialText(row.code), materialText(row.name)]))
  return rows(snapshot?.materials).map((row) => {
    const id = materialText(row.id)
    const code = materialText(row.code) || `物料 #${id}`
    const name = materialText(row.name) || code
    const statusRaw = materialText(row.status)
    const status = statusRaw === '1' ? t('materialCenter.label.enabled') : statusRaw === '0' ? t('materialCenter.label.disabled') : materialStatus(statusRaw, t)
    const categoryCode = materialText(row.category_code)
    const category = categories.get(categoryCode) || categoryCode
    const unit = materialText(row.unit)
    return buildItem({
      id, title: name, statusRaw, status, tone: toneOf(statusRaw === '1' ? 'active' : statusRaw === '0' ? 'pending' : statusRaw),
      summary: `编码：${code} · 分类：${textOrDash(category)} · 计量单位：${textOrDash(unit)}`,
      meta: `类型：${textOrDash(row.material_type)} · 关键等级：${textOrDash(row.critical_level)} · 安全库存：${countText(row.safety_stock)}`,
      fields: [
        { label: '物料编码', value: code }, { label: '物料名称', value: name }, { label: '状态', value: status },
        { label: '规格', value: textOrDash(row.spec) }, { label: '图号', value: textOrDash(row.drawing_no) },
        { label: '计量单位', value: textOrDash(unit) }, { label: '物料类型', value: textOrDash(row.material_type) },
        { label: '关键等级', value: textOrDash(row.critical_level) }, { label: '分类', value: textOrDash(category) },
        { label: '安全库存', value: countText(row.safety_stock) }, { label: '建议价', value: countText(row.price_suggested) },
        { label: '创建时间', value: dateText(row.created_at) }, { label: '更新时间', value: dateText(row.updated_at) },
        { label: '备注', value: textOrDash(row.remark) },
      ],
      record: row,
    })
  })
}

function inventoryItems(snapshot: MaterialSnapshot | undefined, t: WorkbenchT): readonly MaterialListItem[] {
  const materials = new Map(rows(snapshot?.materials).map(row => [materialText(row.id), row]))
  return rows(snapshot?.inventory).map((row) => {
    const id = materialText(row.id)
    const master = materials.get(materialText(row.material_id))
    const name = materialText(row.material_name ?? master?.name)
    const code = materialText(row.code) || `台账 #${id}`
    const quantity = materialNumber(row.quantity)
    const statusRaw = materialText(row.status)
    const status = materialStatus(statusRaw, t)
    const unit = materialText(row.unit ?? master?.unit)
    const negative = quantity !== undefined && quantity < 0
    return buildItem({
      id, title: name || code, statusRaw, status, tone: negative ? 'warn' : toneOf(statusRaw),
      summary: `数量：${countText(quantity)} ${unit} · 仓库：${textOrDash(row.warehouse)} · 库位：${textOrDash(row.location)}`,
      meta: `批次：${textOrDash(row.batch_no)} · 可用：${countText(row.available_qty)} · 冻结：${countText(row.frozen_qty)} · 最近入库：${dateText(row.last_in_date)}`,
      side: negative ? '负库存' : undefined,
      fields: [
        { label: '物料标识', value: textOrDash(row.material_id) }, { label: '物料名称', value: textOrDash(name) },
        { label: '仓库', value: textOrDash(row.warehouse) }, { label: '库位', value: textOrDash(row.location) },
        { label: '批次号', value: textOrDash(row.batch_no) }, { label: '库存数量', value: countText(quantity) },
        { label: '单位', value: textOrDash(unit) }, { label: '可用数量', value: countText(row.available_qty) },
        { label: '冻结数量', value: countText(row.frozen_qty) }, { label: '单位成本', value: countText(row.unit_cost) },
        { label: '库存金额', value: countText(row.total_cost) }, { label: '状态', value: status },
        { label: '最近入库', value: dateText(row.last_in_date) }, { label: '最近出库', value: dateText(row.last_out_date) },
        { label: '有效期', value: dateText(row.expiry_date) }, { label: '批次标识', value: textOrDash(row.lot_id) },
        { label: '备注', value: textOrDash(row.remark) },
      ],
      record: row,
    })
  })
}

/**
 * 判断到货单是否尚未记录收货。
 * @param record - 到货记录。
 * @returns 尚未记录收货且状态允许时返回 true。
 */
export function arrivalNeedsReceipt(record: BusinessRecord): boolean {
  const receivedAt = materialText(record.received_at)
  const status = materialText(record.status).toLowerCase()
  return receivedAt === '' && !['cancelled', 'canceled', 'completed', 'received'].includes(status)
}

function arrivalItems(snapshot: MaterialSnapshot | undefined, t: WorkbenchT): readonly MaterialListItem[] {
  return rows(snapshot?.arrivals).map((row) => {
    const id = materialText(row.id)
    const code = materialText(row.code ?? row.arrival_no) || `到货 #${id}`
    const name = materialText(row.material_name) || materialText(row.material_id)
    const needs = arrivalNeedsReceipt(row)
    const statusRaw = needs ? 'pending-receipt' : materialText(row.received_at) !== '' ? 'received' : materialText(row.status)
    const status = needs ? '待收货' : materialText(row.received_at) !== '' ? '已收货' : materialStatus(row.status, t)
    const inspection = materialText(row.inspection_status)
    return buildItem({
      id, title: `${code} · ${name || '未填写物料'}`, statusRaw, status, tone: needs ? 'warn' : 'ok',
      summary: `到货数量：${countText(row.arrived_qty)} · 批次：${textOrDash(row.batch_no)} · 仓库：${textOrDash(row.warehouse)}`,
      meta: `到货日期：${dateText(row.arrived_date)} · 采购单：${textOrDash(row.po_id)} · 检验：${inspection === '' ? '—' : materialStatus(inspection, t)}`,
      side: dateText(row.arrived_date) !== '—' ? dateText(row.arrived_date) : undefined,
      stage: needs ? 'pending' : 'done',
      fields: [
        { label: '到货单号', value: code }, { label: '状态', value: status }, { label: '物料名称', value: textOrDash(name) },
        { label: '物料标识', value: textOrDash(row.material_id) }, { label: '到货数量', value: countText(row.arrived_qty) },
        { label: '已收货数量', value: countText(row.received_qty) }, { label: '批次号', value: textOrDash(row.batch_no) },
        { label: '序列号', value: textOrDash(row.serial_no) }, { label: '到货日期', value: dateText(row.arrived_date) },
        { label: '仓库', value: textOrDash(row.warehouse) }, { label: '库位', value: textOrDash(row.location) },
        { label: '采购单', value: textOrDash(row.po_id) }, { label: '供应商', value: textOrDash(row.supplier_id) },
        { label: '项目', value: textOrDash(row.project_id) }, { label: '报关/到货人', value: textOrDash(row.arrival_user_id) },
        { label: '检验单', value: textOrDash(row.inspection_id) }, { label: '检验状态', value: inspection === '' ? '—' : materialStatus(inspection, t) },
        { label: '收货时间', value: dateText(row.received_at) }, { label: '收货人', value: textOrDash(row.received_by) },
        { label: '备注', value: textOrDash(row.remark) },
      ],
      record: row,
    })
  })
}

/**
 * 判断盘点单是否仍可完成。
 * @param record - 盘点单记录。
 * @returns 未填写实际日期且未结束时返回 true。
 */
export function stockCheckOpen(record: BusinessRecord): boolean {
  const status = materialText(record.status).toLowerCase()
  return materialText(record.actual_date) === '' && !['completed', 'closed', 'cancelled', 'canceled'].includes(status)
}

function checkerText(value: unknown): string {
  if (Array.isArray(value)) return value.map(item => materialText(item)).filter(Boolean).join('、') || '—'
  const text = materialText(value)
  return text === '' ? '—' : text
}

function stockCheckItems(snapshot: MaterialSnapshot | undefined, t: WorkbenchT): readonly MaterialListItem[] {
  return rows(snapshot?.['stock-checks']).map((row) => {
    const id = materialText(row.id)
    const code = materialText(row.code) || `盘点单 #${id}`
    const statusRaw = materialText(row.status)
    const open = stockCheckOpen(row)
    const status = materialStatus(statusRaw, t)
    const planned = dateText(row.planned_date)
    const tone: MaterialListItem['statusTone'] = open ? 'warn' : 'ok'
    return buildItem({
      id, title: code, statusRaw, status, tone,
      summary: `仓库：${textOrDash(row.warehouse)} · 物料项：${countText(row.total_items)} · 差异项：${countText(row.diff_items)}`,
      meta: `计划日期：${planned} · 实际日期：${dateText(row.actual_date)} · 盘点类型：${textOrDash(row.check_type)} · 负责人：${textOrDash(row.check_leader_id)}`,
      side: planned !== '—' ? planned : undefined,
      stage: open ? 'pending' : 'done',
      fields: [
        { label: '盘点单号', value: code }, { label: '状态', value: status }, { label: '仓库', value: textOrDash(row.warehouse) },
        { label: '盘点类型', value: textOrDash(row.check_type) }, { label: '计划日期', value: planned },
        { label: '实际日期', value: dateText(row.actual_date) }, { label: '盘点项数', value: countText(row.total_items) },
        { label: '一致项数', value: countText(row.matched_items) }, { label: '差异项数', value: countText(row.diff_items) },
        { label: '差异率', value: countText(row.diff_rate) }, { label: '系统金额', value: countText(row.total_value_system) },
        { label: '实际金额', value: countText(row.total_value_actual) }, { label: '差异金额', value: countText(row.total_value_diff) },
        { label: '盘点负责人', value: textOrDash(row.check_leader_id) }, { label: '盘点人', value: checkerText(row.checker_ids) },
        { label: '备注', value: textOrDash(row.remark) },
      ],
      record: row,
    })
  })
}

/**
 * 生成物资中心四个页签共用的台账投影。
 * @param snapshot - 物资授权快照。
 * @param t - 物资文案翻译函数。
 * @returns 四类业务对象的列表投影。
 */
export function buildMaterialWorkspace(snapshot: MaterialSnapshot | undefined, t: WorkbenchT): MaterialWorkspace {
  return {
    materials: materialItems(snapshot, t),
    inventory: inventoryItems(snapshot, t),
    arrivals: arrivalItems(snapshot, t),
    stockChecks: stockCheckItems(snapshot, t),
  }
}
