/** 物资中心容器：编排读取、期间、刷新与下钻，不直接请求或计算业务规则。 */
import { useEffect, useMemo, useState } from 'react'
import { Button, IconRefreshOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { WorkbenchT } from '../../app/page-api.ts'
import type { MaterialMetric, MaterialPeriod, MaterialSnapshot } from './model.ts'
import { createMaterialCenterSource } from './source.ts'
import { materialBoard } from './viewmodel.ts'
import { MaterialBoardView, MaterialKpis } from './MaterialCenterView.tsx'
import { MaterialDetails } from './MaterialDetails.tsx'
import css from './material-center.module.css'

/** 在业务应用中显示完整授权集合，取消旧请求防止迟到响应覆盖新身份。 */
export function MaterialCenter({ t, source = createMaterialCenterSource() }: {
  readonly t: WorkbenchT
  readonly source?: ReturnType<typeof createMaterialCenterSource>
}) {
  const [read] = useState(() => source)
  const [data, setData] = useState<MaterialSnapshot>()
  const [period, setPeriod] = useState<MaterialPeriod>('six-months')
  const [revision, setRevision] = useState(0)
  const [busy, setBusy] = useState(true)
  const [selected, setSelected] = useState<MaterialMetric>()
  useEffect(() => {
    const controller = new AbortController()
    setData(undefined); setSelected(undefined); setBusy(true)
    void read(controller.signal).then((snapshot) => { if (!controller.signal.aborted) setData(snapshot) })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          console.error('[yuanshu] material center failed', error)
          const failure = { state: 'failure' } as const
          setData({ materials: failure, 'material-categories': failure, inventory: failure, arrivals: failure, 'stock-checks': failure })
        }
      }).finally(() => { if (!controller.signal.aborted) setBusy(false) })
    return () => { controller.abort() }
  }, [read, revision])
  const model = useMemo(() => materialBoard(data, new Date(), period), [data, period])
  return <div className={css.page}>
    <div className={css.toolbar}><div className={css.controls}>
      <select aria-label={t('materialCenter.period')} value={period} onChange={(event) => {
        if (event.target.value === 'year' || event.target.value === 'six-months') {
          setPeriod(event.target.value); setSelected(undefined)
        }
      }}><option value="year">{t('materialCenter.year')}</option><option value="six-months">{t('materialCenter.sixMonths')}</option></select>
      <Button size="sm" variant="toolbar" disabled={busy} aria-label={t('materialCenter.refresh')} title={t('materialCenter.refresh')}
        icon={<IconRefreshOutlineRegular size={16} />} onClick={() => { setRevision(value => value + 1) }} />
    </div></div>
    <MaterialKpis metrics={model.kpis} t={t} onDetails={setSelected} />
    <div className={css.scroll}><MaterialBoardView model={model} data={data} t={t} onDetails={setSelected} /></div>
    {selected && <MaterialDetails key={selected.id} metric={selected} data={data} t={t} onClose={() => { setSelected(undefined) }} />}
  </div>
}
