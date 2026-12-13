/** 经营分析页容器：读取授权投影并处理导航。 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import type { WorkbenchT } from '../../app/page-api.ts'
import { useWorkbenchPage } from '../../app/page-api.ts'
import { PORTFOLIO_METRICS } from './model.ts'
import type { History, OperatingSnapshot, PortfolioSnapshot } from './model.ts'
import { loadHistory, loadOperating, loadPortfolio } from './source.ts'
import { portfolioValue } from './viewmodel.ts'
import { BusinessAnalysisView } from './BusinessAnalysisView.tsx'

/** 显示当前登录员工能访问的公司经营分析页面。 */
export function BusinessAnalysisScreen({ t }: { readonly t: WorkbenchT }) {
  const { selectView, openBusinessPanel } = useWorkbenchPage()
  const [snapshot, setSnapshot] = useState<PortfolioSnapshot>()
  const [operating, setOperating] = useState<OperatingSnapshot>()
  const [history, setHistory] = useState<History>()
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setHistory(undefined)
    void loadHistory(controller.signal).catch(() => ({})).then((data) => { if (!controller.signal.aborted) setHistory(data) })
    setSnapshot(undefined)
    setOperating(undefined)
    void Promise.all([loadPortfolio(controller.signal), loadOperating(controller.signal)]).then(([finance, operations]) => {
      if (!controller.signal.aborted) { setSnapshot(finance); setOperating(operations); setLoading(false) }
    })
    return () => { controller.abort() }
  }, [])
  const values = useMemo(() => Object.fromEntries(
    PORTFOLIO_METRICS.map(metric => [metric, portfolioValue(snapshot, metric)]),
  ) as Record<typeof PORTFOLIO_METRICS[number], string>, [snapshot])
  const openProjects = useCallback(() => { selectView('project-operations') }, [selectView])
  const openDomain = useCallback((view: 'organization' | 'customer-resources' | 'procurement-center') => {
    if (view === 'procurement-center') { openBusinessPanel(view); return }
    selectView(view)
  }, [openBusinessPanel, selectView])
  return <BusinessAnalysisView t={t} history={history} values={values} snapshot={snapshot} operating={operating} loading={loading}
    openDomain={openDomain}
    unavailable={!loading && snapshot === undefined}
    onProjects={openProjects} />
}
