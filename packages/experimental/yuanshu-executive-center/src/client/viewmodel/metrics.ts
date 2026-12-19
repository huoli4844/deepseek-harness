/**
 * 总经理工作台视图模型公共工具：档位字段、数值格式化与销售月度序列。
 *
 * 纯函数，不依赖 React、fetch 或展示组件；所有缺失值保持 undefined，交给展示层渲染占位符。
 */
import type { Availability, LoadResult, RawOperatingOverview } from '../model.ts'
import type { FieldModel, MetricModel, SalesMonthsModel, SectionState } from '../view-model.ts'

/** 业务来源展示名，避免在页面暴露请求地址。 */
export const SOURCES = {
  profile: '岗位档案',
  briefing: '岗位简报',
  decisions: '岗位决策队列',
  assistant: '工作台风险与任务投影',
  projectOperations: '项目运营汇总',
  finance: '财务项目组合汇总',
  overview: '经营分析汇总',
  quality: '质量汇总（待接入）',
  flowCounts: '业务流程计数（待接入）',
  approvals: '待审批任务（待接入）',
} as const

const numberFormatter = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 2 })

/**
 * 格式化数字；undefined 保持 undefined。
 * @param value - 原始数字。
 * @returns 千分位文本。
 */
export function formatNumber(value: number | undefined): string | undefined {
  return value === undefined ? undefined : numberFormatter.format(value)
}

/**
 * 格式化计数指标。
 * @param value - 原始计数。
 * @param unit - 中文单位。
 * @returns 带单位的展示值。
 */
export function formatCount(value: number | undefined, unit: string): string | undefined {
  const text = formatNumber(value)
  return text === undefined ? undefined : `${text} ${unit}`
}

/**
 * 格式化金额（元）。
 * @param value - 原始金额。
 * @returns 带“元”单位的展示值。
 */
export function formatAmount(value: number | undefined): string | undefined {
  const text = formatNumber(value)
  return text === undefined ? undefined : `${text} 元`
}

/**
 * 格式化百分比。
 * @param value - 原始百分比数值。
 * @returns 带百分号的展示值。
 */
export function formatPercent(value: number | undefined): string | undefined {
  const text = formatNumber(value)
  return text === undefined ? undefined : `${text}%`
}

/**
 * 格式化分子/分母比例。
 * @param value - 分子。
 * @param total - 分母。
 * @returns 两者都存在时返回`分子/分母`。
 */
export function formatPair(value: number | undefined, total: number | undefined): string | undefined {
  const left = formatNumber(value)
  const right = formatNumber(total)
  return left === undefined || right === undefined ? undefined : `${left}/${right}`
}

/**
 * 构造 A 档字段；值为 undefined 时由展示层渲染“接口就绪 · 待抓样”。
 * @param value - 已格式化的真实值。
 * @param source - 业务来源名称。
 * @returns 字段展示模型。
 */
export function fieldOf(value: string | undefined, source: string): FieldModel<string> {
  return { value, tier: 'ready', source }
}

/**
 * 构造 B/C 档占位字段，值恒为 undefined。
 * @param tier - 档位。
 * @param source - 业务来源或缺口说明。
 * @returns 占位字段展示模型。
 */
export function pendingField(tier: Extract<Availability, 'schema-pending' | 'not-connected'>, source: string): FieldModel<string> {
  return { value: undefined, tier, source }
}

/**
 * 构造指标卡。
 * @param id - 指标标识。
 * @param label - 指标名称。
 * @param value - 已格式化的展示值。
 * @param source - 业务来源名称。
 * @returns 指标卡展示模型。
 */
export function metricOf(id: string, label: string, value: string | undefined, source: string): MetricModel {
  return { id, label, field: fieldOf(value, source) }
}

/**
 * 把接口读取结果映射为区域状态。
 * @param result - 数据层返回的单项结果。
 * @returns 区域状态。
 */
export function sectionOf(result: LoadResult<unknown>): SectionState {
  return result.state === 'ready' ? 'ready' : result.state
}

/**
 * 构造月度销售签约额展示模型。
 * @param result - 经营分析汇总结果。
 * @returns 销售月度展示模型。
 */
export function buildSalesMonthsModel(result: LoadResult<RawOperatingOverview>): SalesMonthsModel {
  const state = sectionOf(result)
  const rows = result.state === 'ready'
    ? (result.data.salesMonths ?? []).map(row => ({ month: row.month, amount: `${numberFormatter.format(row.amount)} 元` }))
    : []
  return {
    state,
    rows,
    placeholder: fieldOf(undefined, SOURCES.overview),
    note: '口径：按合同签订日期汇总最近六个完整自然月，排除草稿和作废合同；单模块失败时不展示。',
  }
}
