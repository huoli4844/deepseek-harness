/** 采购负责人概览展示：消费已验证快照，不请求接口、不持有业务状态。 */
import { useCallback } from 'react'
import { ChartHover } from '../../shared/ChartHover.tsx'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { ProcurementT } from './model.ts'
import type { LedgerSummary, PurchaseOrder, ReadResult } from './model.ts'
import { orderRiskCounts, procurementNumber, supplierExposure } from './viewmodel.ts'
import css from './procurement.module.css'

/** 按区域单独展示拒绝或加载失败，不泄露接口诊断内容。 */
export function ProcurementReadState({ result, loading, t }: {
  readonly result: ReadResult<unknown> | undefined
  readonly loading: boolean
  readonly t: ProcurementT
}) {
  return loading ? <p role="status">{t('purchase.loading')}</p> : result?.state !== 'ready'
    ? <p role="alert">{t(result?.state === 'denied' ? 'purchase.denied' : 'purchase.failed')}</p> : null
}

/** 全局台账卡片不受订单检索影响，明确区分全局与检索范围。 */
export function ProcurementOverview({ ledger, loading, t }: {
  readonly ledger: ReadResult<LedgerSummary> | undefined
  readonly loading: boolean
  readonly t: ProcurementT
}) {
  const summary = ledger?.state === 'ready' ? ledger.data : undefined
  const metrics = [
    ['purchase.orders', summary?.orderCount, false], ['purchase.amount', summary?.orderAmount, true],
    ['purchase.pending', summary?.pendingRequests, false], ['purchase.received', summary?.receivedAmount, true],
    ['purchase.paid', summary?.paidAmount, true], ['purchase.payable', summary?.pendingPayment, true],
  ] as const
  return <section className={css.overview} aria-label={t('purchase.overview')}>
    <div className={css.cards}>{metrics.map(([label, value, amount]) => <article key={label} className={css.metric}>
      <span>{t(label)}</span><strong>{loading ? '— — —' : procurementNumber(value, amount)}</strong>
    </article>)}</div>
    <ProcurementReadState result={ledger} loading={loading} t={t} />
    {summary?.inconsistent && <p role="alert">{t('purchase.inconsistent')}</p>}
    <p className={css.hint}>{t('purchase.amountNote')}</p>
  </section>
}

/** 交付关注项可切换订单范围，供应商图只使用已完整读取的订单。 */
export function ProcurementInsights({ items, loading, result, t, onFocus }: {
  readonly items: readonly PurchaseOrder[] | undefined
  readonly loading: boolean
  readonly result: ReadResult<unknown> | undefined
  readonly t: ProcurementT
  readonly onFocus: (focus: 'overdue' | 'undated') => void
}) {
  const risk = items === undefined ? undefined : orderRiskCounts(items)
  const suppliers = items === undefined ? undefined : supplierExposure(items)
  const focusOverdue = useCallback(() => { onFocus('overdue') }, [onFocus])
  const focusUndated = useCallback(() => { onFocus('undated') }, [onFocus])
  return <ChartHover><div className={css.insights}>
    <section className={css.panel}>
      <h2>{t('purchase.risks')}</h2>
      <p className={css.hint}>{t('purchase.scopeFiltered')}</p>
      <div className={css.focusCards}>
        <Button variant="outline" onClick={focusOverdue} disabled={!items}>
          {t('purchase.overdue')}<strong>{procurementNumber(risk?.overdue)}</strong>
        </Button>
        <Button variant="outline" onClick={focusUndated} disabled={!items}>
          {t('purchase.undated')}<strong>{procurementNumber(risk?.undated)}</strong>
        </Button>
      </div>
      <ProcurementReadState result={result} loading={loading} t={t} />
    </section>
    <section className={css.panel}>
      <h2>{t('purchase.distribution')}</h2>
      <p className={css.hint}>{t('purchase.distributionNote')}</p>
      {suppliers?.slice(0, 5).map(row => <div className={css.supplier} key={row.name} data-chart-tip={`${row.name} · ${procurementNumber(row.amount, true)} · ${(row.share * 100).toFixed(1)}%`}>
        <span title={row.name}>{row.name}</span><b>{procurementNumber(row.amount, true)}</b>
        <span className={css.track}><i style={{ width: `${row.share * 100}%` }} /></span>
        <small>{t('purchase.exposure', { count: row.count, share: (row.share * 100).toFixed(1) })}</small>
      </div>)}
      {items !== undefined && suppliers === undefined && <p>{t('purchase.partial')}</p>}
      {suppliers?.length === 0 && <p>{t('purchase.empty')}</p>}
      <ProcurementReadState result={result} loading={loading} t={t} />
    </section>
  </div></ChartHover>
}
