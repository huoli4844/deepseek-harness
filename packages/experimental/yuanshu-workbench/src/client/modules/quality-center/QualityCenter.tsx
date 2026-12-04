/** 质量中心容器：编排完整读取、期间切换、刷新和下钻，不承载统计规则或直接请求。 */
import { useEffect, useMemo, useState } from 'react'
import { Button, IconRefreshOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { WorkbenchT } from '../../app/page-api.ts'
import type { QualityMetric, QualityPeriod, QualitySnapshot } from './model.ts'
import { createQualitySource } from './source.ts'
import { qualityBoard } from './viewmodel.ts'
import { QualityKpis, QualityAttention } from './QualityOverview.tsx'
import { QualityChartCard } from './QualityCharts.tsx'
import { QualityDetails } from './QualityDetails.tsx'
import css from './quality-center.module.css'

/** 业务菜单的只读质量综合面板；数据源可注入，卸载和刷新时取消旧读取。 */
export function QualityCenter({ t, source = createQualitySource() }: {
  readonly t: WorkbenchT
  readonly source?: ReturnType<typeof createQualitySource>
}) {
  const [read] = useState(() => source)
  const [period, setPeriod] = useState<QualityPeriod>('six-months')
  const [revision, setRevision] = useState(0)
  const [snapshot, setSnapshot] = useState<QualitySnapshot>()
  const [loading, setLoading] = useState(true)
  const [selected, setSelected] = useState<QualityMetric>()
  useEffect(() => {
    const controller = new AbortController()
    setSnapshot(undefined); setSelected(undefined); setLoading(true)
    void read(controller.signal).then((result) => { if (!controller.signal.aborted) setSnapshot(result) })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          console.error('[yuanshu] quality board failed', error)
          const failure = { state: 'failure' } as const
          setSnapshot({ inspections: failure, 'ncm-orders': failure, 'quality-exceptions': failure, arrivals: failure })
        }
      }).finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => { controller.abort() }
  }, [read, revision])
  const model = useMemo(() => qualityBoard(snapshot, new Date(), period), [snapshot, period])
  return <div className={css.page}>
    <div className={css.toolbar}><div className={css.controls}>
      <select aria-label={t('quality.period')} value={period} onChange={(event) => {
        if (event.target.value === 'year' || event.target.value === 'six-months') {
          setPeriod(event.target.value); setSelected(undefined)
        }
      }}><option value="year">{t('quality.year')}</option><option value="six-months">{t('quality.sixMonths')}</option></select>
      <Button size="sm" variant="toolbar" disabled={loading} aria-label={t('quality.refresh')} title={t('quality.refresh')}
        icon={<IconRefreshOutlineRegular size={16} />} onClick={() => { setRevision(value => value + 1) }} />
    </div></div>
    <QualityKpis metrics={model.kpis} t={t} onDetails={setSelected} />
    <div className={css.scroll}><div className={css.grid}>
      {model.charts.map(metric => <QualityChartCard key={metric.id} metric={metric} t={t} onDetails={setSelected} />)}
      <QualityAttention metrics={model.risks} t={t} onDetails={setSelected} />
    </div></div>
    {selected && <QualityDetails key={selected.id} metric={selected} t={t} onClose={() => { setSelected(undefined) }} />}
  </div>
}
