/** 物资台账纯视图模型：风险下钻目标、台账筛选、阶段统计与分页页码窗口，不依赖 React、网络或文案翻译。 */
import type { MaterialMetricId, MaterialStage } from './model.ts'
import type { MaterialListItem } from './material-workspace.ts'

/** 可承接物资台账跳转的顶级页签。 */
export type MaterialLedgerTab = 'inventory' | 'arrivals' | 'stock-checks'

/** 物资台账及其子页签标识。 */
export type MaterialLedgerSubTab = 'inventory' | 'materials' | 'records' | 'review' | 'checks' | 'diff'

/** 风险关注项对应的台账页签与子页签。 */
export interface MaterialDrillTarget {
  readonly tab: MaterialLedgerTab
  readonly sub: 'inventory' | 'materials' | 'records' | 'checks'
}

/** 从库存分析或工作台进入台账时携带的记录名单筛选。 */
export interface MaterialLedgerFocus {
  readonly title: string
  readonly ids: readonly string[]
}

/** 物资台账聚焦跳转状态；nonce 变化时重新挂载台账以应用新条件。 */
export interface MaterialJump {
  readonly tab: MaterialLedgerTab
  readonly sub: MaterialLedgerSubTab
  readonly nonce: number
  readonly stage?: MaterialStage | undefined
  readonly focus?: MaterialLedgerFocus | undefined
}

/** 台账当前搜索、状态、办理阶段与外部聚焦条件。 */
export interface MaterialLedgerFilterState {
  readonly query: string
  readonly status: string
  readonly stage: MaterialStage | 'all'
  readonly focus?: MaterialLedgerFocus | undefined
}

/** 台账状态筛选项。 */
export interface MaterialStatusOption {
  readonly value: string
  readonly label: string
}

/** 待办理与已办理记录数，用于快捷筛选上的真实计数。 */
export interface MaterialStageCounts {
  readonly pending: number
  readonly done: number
}

const RISK_TARGETS: Partial<Record<MaterialMetricId, MaterialDrillTarget>> = {
  lowStock: { tab: 'inventory', sub: 'inventory' },
  negativeStock: { tab: 'inventory', sub: 'inventory' },
  uncategorized: { tab: 'inventory', sub: 'materials' },
  missingUnits: { tab: 'inventory', sub: 'materials' },
  missingSafetyStock: { tab: 'inventory', sub: 'materials' },
  overdueChecks: { tab: 'stock-checks', sub: 'checks' },
}

/**
 * 返回库存风险关注项对应的台账位置。
 * @param metricId - 关注项指标标识。
 * @returns 可下钻的台账页签与子页签；暂未提供的统计口径返回 undefined。
 */
export function materialRiskTarget(metricId: MaterialMetricId): MaterialDrillTarget | undefined {
  return RISK_TARGETS[metricId]
}

/**
 * 计算当前分组内可点击的页码，每组最多十个并按当前页所在十页区间切换。
 * @param page - 当前页码。
 * @param pageCount - 总页数。
 * @returns 升序页码列表；无有效页时返回空数组。
 */
export function materialPageNumbers(page: number, pageCount: number): readonly number[] {
  if (pageCount <= 0) return []
  const start = Math.floor((Math.max(1, page) - 1) / 10) * 10 + 1
  const end = Math.min(pageCount, start + 9)
  return Array.from({ length: end - start + 1 }, (_, index) => start + index)
}

/**
 * 按外部聚焦、办理阶段、业务状态与关键词筛选台账条目。
 * @param items - 已投影的台账条目。
 * @param state - 当前筛选条件。
 * @returns 符合条件的台账条目。
 */
export function filterMaterialLedger(items: readonly MaterialListItem[],
  state: MaterialLedgerFilterState): readonly MaterialListItem[] {
  const keyword = state.query.trim().toLowerCase()
  const focusIds = state.focus === undefined ? undefined : new Set(state.focus.ids)
  return items.filter((item) => {
    if (focusIds !== undefined && !focusIds.has(item.id)) return false
    if (state.stage !== 'all' && item.stage !== state.stage) return false
    if (state.status !== '' && item.statusValue !== state.status) return false
    if (keyword !== '' && !item.searchText.includes(keyword)) return false
    return true
  })
}

/**
 * 提取台账记录中实际出现的业务状态选项。
 * @param items - 已投影的台账条目。
 * @returns 按首次出现顺序排列的状态选项。
 */
export function materialStatusOptions(items: readonly MaterialListItem[]): readonly MaterialStatusOption[] {
  const seen = new Map<string, string>()
  for (const item of items) {
    if (item.statusValue !== '' && !seen.has(item.statusValue)) seen.set(item.statusValue, item.status)
  }
  return [...seen].map(([value, label]) => ({ value, label }))
}

/**
 * 统计具备办理阶段的台账条目的待办理与已办理数量。
 * @param items - 已投影的台账条目。
 * @returns 待办理与已办理数量。
 */
export function materialStageCounts(items: readonly MaterialListItem[]): MaterialStageCounts {
  const pending = items.filter(item => item.stage === 'pending').length
  const done = items.filter(item => item.stage === 'done').length
  return { pending, done }
}
