/** 人力工作台首页视图模型：把生命周期概览指标投影为岗位公共关注与待接入分析指标，不访问网络或 React。 */
import type { HumanBoard } from './model.ts'
import { HR_RISK_DEFINITIONS } from './hr-resource-model.ts'
import type { HrTabId } from './hr-resource-model.ts'

/** 一条岗位公共关注：数值来自生命周期概览，不是按个人归属筛选的待办。 */
export interface HumanPublicFocus {
  readonly key: string
  readonly label: string
  readonly value: string
  /** 指标缺失时为 true，展示层据此补充抓样状态，不填零。 */
  readonly pending: boolean
  readonly note: string
  readonly tone: 'warn' | 'neutral'
  readonly tab: HrTabId
  readonly resource: string
}

/** 人力分析中待接入正式统计口径的指标，不展示推算值。 */
export interface HumanAnalysisPendingMetric {
  readonly label: string
  readonly detail: string
}

/** 人力分析待接入指标；后台未提供统计口径前不得填 0 或估算。 */
export const HUMAN_ANALYSIS_PENDING: readonly HumanAnalysisPendingMetric[] = [
  { label: '招聘周期', detail: '暂未开放正式统计口径' },
  { label: '人力成本', detail: '暂未开放正式统计口径' },
  { label: '离职率', detail: '暂未开放正式统计口径' },
]

/**
 * 将生命周期概览的五项风险指标映射为岗位公共关注卡片。
 * @param board - 由生命周期概览生成的看板模型。
 * @returns 每项关注目标页签与资源；缺失数值保持占位并标记 pending。
 */
export function humanPublicFocuses(board: HumanBoard): readonly HumanPublicFocus[] {
  return HR_RISK_DEFINITIONS.map((definition) => {
    const raw = board.cards.find(card => card.label === definition.metricLabel)?.value
    const numeric = raw === undefined ? undefined : Number(raw)
    return {
      key: definition.key,
      label: definition.title,
      value: raw === undefined ? '— — —' : `${raw} ${definition.unit}`,
      pending: raw === undefined,
      note: definition.hint,
      tone: numeric !== undefined && numeric > 0 ? 'warn' : 'neutral',
      tab: definition.tab,
      resource: definition.resource,
    }
  })
}
