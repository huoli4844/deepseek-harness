/** 质量工作台快捷入口与关注项下钻目标；只描述导航意图，不依赖 React、网络或展示文案。 */
import type { MetricId, QualityClosureView, QualityInspectionView, QualityIssueView } from './model.ts'

/** 打开质量业务台账的目标页签与子页签。 */
export type QualityLedgerTarget =
  | { readonly tab: 'inspections'; readonly view: QualityInspectionView }
  | { readonly tab: 'issues'; readonly view: QualityIssueView }
  | { readonly tab: 'closure'; readonly view: QualityClosureView }

/** 快捷入口目标：进入业务台账或质量分析。 */
export type QualityQuickTarget =
  | { readonly kind: 'ledger'; readonly target: QualityLedgerTarget }
  | { readonly kind: 'analysis' }

/** 一条岗位快捷入口定义。 */
export interface QualityQuickLink {
  readonly id: string
  readonly label: string
  readonly hint: string
  readonly target: QualityQuickTarget
}

/** 我的工作台快捷入口：按检验员与质量工程师动线列出常用台账与质量分析。 */
export const QUALITY_QUICK_LINKS: readonly QualityQuickLink[] = [
  { id: 'inspection-records', label: '检验记录', hint: '查看记录并登记检验结论',
    target: { kind: 'ledger', target: { tab: 'inspections', view: 'records' } } },
  { id: 'inspection-plans', label: '检验计划', hint: '核对检验类型、采样方式与版本',
    target: { kind: 'ledger', target: { tab: 'inspections', view: 'plans' } } },
  { id: 'ncm-orders', label: '不合格品单', hint: '登记不合格处置与数量',
    target: { kind: 'ledger', target: { tab: 'issues', view: 'ncm' } } },
  { id: 'quality-exceptions', label: '质量异常', hint: '更新异常进展、根因与整改措施',
    target: { kind: 'ledger', target: { tab: 'issues', view: 'exceptions' } } },
  { id: 'arrival-links', label: '到货批次关联', hint: '追溯到货、检验与异常线索',
    target: { kind: 'ledger', target: { tab: 'closure', view: 'arrivals' } } },
  { id: 'capa-release', label: 'CAPA 与放行', hint: '维护质量异常整改措施',
    target: { kind: 'ledger', target: { tab: 'closure', view: 'capa' } } },
  { id: 'analysis', label: '质量分析', hint: '查看趋势、分布与关注项',
    target: { kind: 'analysis' } },
]

/**
 * 将质量分析关注项映射到对应业务台账；没有对应台账的指标返回 undefined。
 * @param id - 质量指标标识。
 * @returns 业务台账目标页签与子页签，或 undefined。
 */
export function qualityAttentionLedger(id: MetricId): QualityLedgerTarget | undefined {
  switch (id) {
    case 'openExceptions':
    case 'dueExceptions':
    case 'overdueExceptions':
      return { tab: 'issues', view: 'exceptions' }
    case 'overdueNcm':
      return { tab: 'issues', view: 'ncm' }
    case 'capa':
    case 'concession':
      return { tab: 'closure', view: 'capa' }
    default:
      return undefined
  }
}
