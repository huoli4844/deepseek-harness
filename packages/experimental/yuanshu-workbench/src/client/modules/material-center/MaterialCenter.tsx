/** 物资中心容器：编排读取、期间与下钻，不直接请求或计算业务规则。 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import type { WorkbenchT } from '../../app/page-api.ts'
import type { MaterialMetric, MaterialPeriod, MaterialSnapshot } from './model.ts'
import { createMaterialCenterSource } from './source.ts'
import { materialBoard } from './viewmodel.ts'
import { MaterialBoardView, MaterialKpis } from './MaterialCenterView.tsx'
import { MaterialDetails } from './MaterialDetails.tsx'
import { CompactOverview } from '../../shared/CompactOverview.tsx'
import css from './material-center.module.css'

/** 在业务应用中显示完整授权集合，取消旧请求防止迟到响应覆盖新身份。 */
export function MaterialCenter({ t, source = createMaterialCenterSource() }: {
  readonly t: WorkbenchT
  readonly source?: ReturnType<typeof createMaterialCenterSource>
}) {
  const [read] = useState(() => source)
  const [data, setData] = useState<MaterialSnapshot>()
  const [period, setPeriod] = useState<MaterialPeriod>('six-months')
  const [selected, setSelected] = useState<MaterialMetric>()
  const closeDetails = useCallback(() => { setSelected(undefined) }, [])
  useEffect(() => {
    const controller = new AbortController()
    setData(undefined); setSelected(undefined)
    void read(controller.signal, (value) => { if (!controller.signal.aborted) setData(value) })
      .then((snapshot) => { if (!controller.signal.aborted) setData(snapshot) })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          console.error('[yuanshu] material center failed', error)
          const failure = { state: 'failure' } as const
          setData({ materials: failure, 'material-categories': failure, inventory: failure, arrivals: failure, 'stock-checks': failure })
        }
      })
    return () => { controller.abort() }
  }, [read])
  const model = useMemo(() => materialBoard(data, new Date(), period), [data, period])
  return <div className={css.page}>
    <CompactOverview actions={<div className={css.controls}>
      <select aria-label={t('materialCenter.period')} value={period} onChange={(event) => {
        if (event.target.value === 'year' || event.target.value === 'six-months') {
          setPeriod(event.target.value); setSelected(undefined)
        }
      }}><option value="year">{t('materialCenter.year')}</option><option value="six-months">{t('materialCenter.sixMonths')}</option></select>
    </div>}>
      <MaterialKpis metrics={model.kpis} t={t} onDetails={setSelected} />
    </CompactOverview>
    <div className={css.scroll}><MaterialBoardView model={model} data={data} t={t} onDetails={setSelected} /></div>
    {selected && <MaterialDetails key={selected.id} metric={selected} data={data} t={t} onClose={closeDetails} />}
  </div>
}
