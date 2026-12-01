/** 编排岗位简报与项目财务读取、顶栏展示；不实现业务指标口径或宿主鉴权。 */
import { useEffect, useState } from 'react'
import type { WorkbenchT } from '../../app/page-api.ts'
import type { HeaderMetricsData } from './model.ts'
import { readBriefingMetrics, readCeoFinance } from './source.ts'
import { HeaderMetrics } from './HeaderMetrics.tsx'

/** 随登录身份读取全局指标，定时更新顶栏。 */
export function HeaderMetricsContainer({ live, t }: {
  readonly live: boolean
  readonly t: WorkbenchT
}) {
  const [liveData, setLiveData] = useState<HeaderMetricsData>()
  useEffect(() => {
    if (!live) return
    const controller = new AbortController()
    setLiveData(undefined)
    const refresh = () => {
      void readBriefingMetrics(controller.signal).then((data) => {
        const kpis = data?.kpis
        if (!controller.signal.aborted && kpis !== undefined) {
          setLiveData(current => ({ ...current, kpis }))
        }
      })
      void readCeoFinance(controller.signal).then((finance) => {
        if (!controller.signal.aborted && finance !== undefined) {
          setLiveData(current => ({ ...current, finance }))
        }
      })
    }
    refresh()
    const timer = setInterval(refresh, 3_600_000)
    return () => { clearInterval(timer); controller.abort() }
  }, [live])
  return <HeaderMetrics live={live} liveData={liveData} t={t} />
}
