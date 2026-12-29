/** 我的物资工作台展示区块：岗位办理动线入口与仓库公共风险卡，只消费已计算指标与回调。 */
import type { WorkbenchT } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { MaterialMetric } from './model.ts'
import { materialStateLabel, materialValue } from './presentation.ts'
import css from './material-workbench.module.css'

/** 一条岗位办理动线入口。 */
export interface MaterialFlowStep {
  readonly id: string
  readonly title: string
  readonly detail: string
  readonly hint: string
  readonly disabled: boolean
  readonly onClick: () => void
}

/**
 * 渲染岗位办理动线入口。
 * @param props - 按到货收货、库存台账、盘点差异、库存风险排列的步骤。
 * @returns 办理动线区块。
 */
export function MaterialFlowNav({ steps }: { readonly steps: readonly MaterialFlowStep[] }) {
  return <section className={css.flowNav} aria-label="物资岗位办理动线">
    {steps.map(step => <button type="button" key={step.id} className={css.flowStep} disabled={step.disabled}
      onClick={step.onClick}>
      <strong>{step.title}</strong>
      <span className={css.flowDetail}>{step.detail}</span>
      <small className={css.flowHint}>{step.hint}</small>
    </button>)}
  </section>
}

/**
 * 渲染仓库公共风险卡；指标来自库存分析关注项，点击可到对应台账按记录筛选核对。
 * @param props - 关注项指标、风险说明、文案函数、下钻与查看分析回调。
 * @returns 公共风险卡区块。
 */
export function MaterialPublicRiskPanel({ metrics, riskNote, t, onOpenRisk, onOpenAnalysis }: {
  readonly metrics: readonly MaterialMetric[]
  readonly riskNote: string
  readonly t: WorkbenchT
  readonly onOpenRisk?: ((metric: MaterialMetric) => void) | undefined
  readonly onOpenAnalysis?: (() => void) | undefined
}) {
  return <section className={css.publicRisks} aria-label="仓库公共风险">
    <header className={css.publicRiskHead}>
      <div>
        <h3>仓库公共风险</h3>
        <span>不属于个人待办</span>
      </div>
      {onOpenAnalysis !== undefined && <button type="button" className={css.riskMore} onClick={onOpenAnalysis}>查看库存分析</button>}
    </header>
    <div className={css.riskChips}>
      {metrics.map((metric) => {
        const ready = metric.state === 'ready'
        const warn = ready && (metric.value ?? 0) > 0
        return <button type="button" key={metric.id} className={css.riskChip} data-tone={warn ? 'warn' : 'neutral'}
          disabled={!ready || onOpenRisk === undefined} title={ready ? '点击在对应台账中筛选核对' : materialStateLabel(metric.state)}
          onClick={() => { onOpenRisk?.(metric) }}>
          <span>{t(`materialCenter.${metric.id}`)}</span>
          <strong>{ready ? materialValue(metric.value) : '— — —'}</strong>
          {!ready && <small>{materialStateLabel(metric.state)}</small>}
        </button>
      })}
    </div>
    <p className={css.riskNote}>{riskNote}</p>
  </section>
}
