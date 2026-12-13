/** 质量中心容器：编排完整读取、期间切换和下钻，不承载统计规则或直接请求。 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import type { WorkbenchT } from '../../app/page-api.ts'
import type { QualityMetric, QualityPeriod, QualitySnapshot } from './model.ts'
import { createQualitySource } from './source.ts'
import { qualityBoard } from './viewmodel.ts'
import { QualityKpis, QualityAttention } from './QualityOverview.tsx'
import { QualityChartCard } from './QualityCharts.tsx'
import { QualityDetails } from './QualityDetails.tsx'
import { CompactOverview } from '../../shared/CompactOverview.tsx'
import css from './quality-center.module.css'

/** 业务菜单的只读质量综合面板；数据源可注入，卸载时取消旧读取。 */
export function QualityCenter({ t, source = createQualitySource() }: {
  readonly t: WorkbenchT
  readonly source?: ReturnType<typeof createQualitySource>
}) {
  const [read] = useState(() => source)
  const [period, setPeriod] = useState<QualityPeriod>('six-months')
  const [snapshot, setSnapshot] = useState<QualitySnapshot>()
  const [selected, setSelected] = useState<QualityMetric>()
  const closeDetails = useCallback(() => { setSelected(undefined) }, [])
  useEffect(() => {
    const controller = new AbortController()
    setSnapshot(undefined); setSelected(undefined)
    void read(controller.signal, (value) => { if (!controller.signal.aborted) setSnapshot(value) })
      .then((result) => { if (!controller.signal.aborted) setSnapshot(result) })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          console.error('[yuanshu] quality board failed', error)
          const failure = { state: 'failure' } as const
          setSnapshot({ inspections: failure, 'ncm-orders': failure, 'quality-exceptions': failure, arrivals: failure })
        }
      })
    return () => { controller.abort() }
  }, [read])
  const model = useMemo(() => qualityBoard(snapshot, new Date(), period), [snapshot, period])
  return <div className={css.page}>
    <CompactOverview actions={<div className={css.controls}>
      <select aria-label={t('quality.period')} value={period} onChange={(event) => {
        if (event.target.value === 'year' || event.target.value === 'six-months') {
          setPeriod(event.target.value); setSelected(undefined)
        }
      }}><option value="year">{t('quality.year')}</option><option value="six-months">{t('quality.sixMonths')}</option></select>
    </div>}>
      <QualityKpis metrics={model.kpis} t={t} onDetails={setSelected} />
    </CompactOverview>
    <div className={css.scroll}><div className={css.grid}>
      {model.charts.map(metric => <QualityChartCard key={metric.id} metric={metric} t={t} onDetails={setSelected} />)}
      <QualityAttention metrics={model.risks} t={t} onDetails={setSelected} />
    </div></div>
    {selected && <QualityDetails key={selected.id} metric={selected} t={t} onClose={closeDetails} />}
  </div>
}
