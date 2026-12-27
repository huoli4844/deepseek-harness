/** 人力单据资源概览：读取后台 overview 指标与状态分布，失败或无数据时不占位显示。 */
import { useEffect, useMemo, useState } from 'react'
import { BusinessReadError } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { fetchHrResourceOverview } from './hr-resource-overview-source.ts'
import type { HrResourceOverview } from './hr-resource-overview-model.ts'
import { hrResourceOverviewMetrics, hrResourceOverviewStages } from './hr-resource-overview-viewmodel.ts'
import type { HrResourceSchema } from './hr-resource-model.ts'
import css from './hr-resource-overview.module.css'

/**
 * 渲染指定资源的概览指标与状态分布；后台未授权或失败时静默隐藏，不影响单据台账。
 * @param props - 单据资源标识与当前资源表单契约。
 * @returns 资源概览区块，无可用数据时返回 null。
 */
export function HrResourceOverview({ resource, schema, onStages }: {
  readonly resource: string
  readonly schema: HrResourceSchema | undefined
  /** 状态分布读取完成后回传给列表面板，用于状态快捷筛选的数量。 */
  readonly onStages?: ((stages: readonly { readonly status: string; readonly count: number }[]) => void) | undefined
}) {
  const [overview, setOverview] = useState<HrResourceOverview>()
  useEffect(() => {
    const controller = new AbortController()
    setOverview(undefined)
    void fetchHrResourceOverview(resource, controller.signal).then((value) => {
      if (controller.signal.aborted) return
      setOverview(value)
      onStages?.(value.stages)
    }).catch((error: unknown) => {
      if (controller.signal.aborted) return
      setOverview(undefined)
      if (!(error instanceof BusinessReadError)) console.warn('[yuanshu] human resource overview failed', error)
    })
    return () => { controller.abort() }
  }, [resource, onStages])
  const metrics = useMemo(() => overview === undefined ? [] : hrResourceOverviewMetrics(overview), [overview])
  const stages = useMemo(() => overview === undefined ? []
    : hrResourceOverviewStages(overview, schema), [overview, schema])
  if (overview === undefined || (metrics.length === 0 && stages.length === 0)) return null
  return <section className={css.overview} aria-label="资源概览">
    <header className={css.header}>
      <h3>资源概览</h3>
      <span>{schema?.title ?? resource}</span>
    </header>
    {metrics.length > 0 && <dl className={css.metrics}>{metrics.map(metric => <div key={metric.key} className={css.metric}>
      <dt>{metric.label}</dt><dd>{metric.value}</dd>
    </div>)}</dl>}
    {stages.length > 0 && <div className={css.stages}>{stages.map(stage => <span key={stage.key} className={css.stage}>
      {stage.label}<strong>{stage.count}</strong>
    </span>)}</div>}
  </section>
}
