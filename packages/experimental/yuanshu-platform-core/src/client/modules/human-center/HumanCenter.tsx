/** 人力中心容器：加载员工生命周期概览；不在展示层读取接口。 */
import { useEffect, useMemo, useState } from 'react'
import { fetchHrLifecycleOverview } from './lifecycle-source.ts'
import type { HrLifecycleOverview } from './lifecycle-source.ts'
import { humanBoard } from './viewmodel.ts'
import { fetchHumanRecordCounts } from './records-source.ts'
import type { HumanRecordCount } from './records-source.ts'
import { humanRecordItems } from './records-viewmodel.ts'
import { loadHumanDecisions } from './decision-source.ts'
import type { HumanDecisionSnapshot } from './decision-model.ts'
import { humanDecisionBoard } from './decision-viewmodel.ts'
import { HumanDecisionScreen } from './HumanDecisionScreen.tsx'
import { ManagementPeriodControls } from '../../shared/management/ManagementPeriodControls.tsx'
import type { ManagementPeriod } from '../../shared/management/period-model.ts'
import styles from '../../shared/management/management.module.css'
import { financeMonths } from '../finance-center/dates.ts'
import { HumanMetrics } from './HumanMetrics.tsx'
import { HumanScreen } from './HumanScreen.tsx'
import { ManagementTabs } from '../../shared/management/ManagementTabs.tsx'
import css from './human-center.module.css'

/** 展示本人有权访问的人力资源概览。 */
export function HumanCenter() {
  const [tab, setTab] = useState('overview')
  const [mode, setMode] = useState<ManagementPeriod>('month')
  const [month, setMonth] = useState(() => financeMonths(new Date()).at(-1) ?? '')
  const [decisionSnapshot, setDecisionSnapshot] = useState<HumanDecisionSnapshot>()
  const [overview, setOverview] = useState<HrLifecycleOverview>()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [recordCounts, setRecordCounts] = useState<readonly HumanRecordCount[]>()
  const [recordsLoading, setRecordsLoading] = useState(true)
  useEffect(() => {
    const controller = new AbortController()
    setDecisionSnapshot(undefined)
    void loadHumanDecisions(controller.signal, (value) => {
      if (!controller.signal.aborted) setDecisionSnapshot(value)
    }).catch((error: unknown) => { if (!controller.signal.aborted) console.error('[yuanshu] human decisions failed', error) })
    setOverview(undefined)
    setLoading(true)
    setError(false)
    setRecordCounts(undefined)
    setRecordsLoading(true)
    void fetchHrLifecycleOverview(controller.signal).then((value) => {
      if (!controller.signal.aborted) setOverview(value)
    }).catch(() => {
      if (!controller.signal.aborted) { setOverview(undefined); setError(true) }
    }).finally(() => { if (!controller.signal.aborted) setLoading(false) })
    void fetchHumanRecordCounts(controller.signal, (value) => {
      if (!controller.signal.aborted) setRecordCounts(value)
    }).then((value) => {
      if (!controller.signal.aborted) setRecordCounts(value)
    }).catch(() => {}).finally(() => { if (!controller.signal.aborted) setRecordsLoading(false) })
    return () => { controller.abort() }
  }, [])
  const board = useMemo(() => humanBoard(overview), [overview])
  const decision = useMemo(() => humanDecisionBoard(board, decisionSnapshot, month, mode), [board, decisionSnapshot, month, mode])
  const updated = decisionSnapshot?.updated ? new Date(decisionSnapshot.updated).toLocaleTimeString('zh-CN', { timeZone: 'Asia/Shanghai' }) : undefined
  return <div className={css.page}>
    <div className={styles.heading}>
      <ManagementTabs label="人力中心信息范围" value={tab} onChange={setTab} items={[
        { id: 'overview', label: '管理概览' }, { id: 'projects', label: '项目投入' },
        { id: 'people', label: '人员结构' }, { id: 'records', label: '业务单据' },
      ]} /><ManagementPeriodControls month={month} mode={mode} onMonth={setMonth} onMode={setMode} updated={updated} /></div>
    <div className={css.scroll} role="tabpanel" aria-label={{ overview: '管理概览', projects: '项目投入', people: '人员结构', records: '业务单据' }[tab]} key={tab}>
      <p className={css.explanation}>{tab === 'projects' ? `${decision.month} 工时与计价成本；人员分配为当前快照`
        : tab === 'people' ? '当前在职人员、关键岗位、司龄及最近变更'
          : tab === 'records' ? '当前账号可见的各类人力业务单据总数' : '当前人员状态与用工风险；工时及工资指标按所选期间'}</p>
      {tab === 'overview' && <><HumanMetrics cards={board.cards} /><HumanDecisionScreen board={decision} section="overview" /></>}
      {tab === 'projects' && <HumanDecisionScreen board={decision} section="projects" />}
      {tab === 'people' && <><HumanDecisionScreen board={decision} section="people" />
        <HumanScreen showMetrics={false} section="people" board={board} records={[]} loading={loading}
          recordsLoading={recordsLoading} error={error} /></>}
      {tab === 'records' && <HumanScreen showMetrics={false} section="records" board={board} records={humanRecordItems(recordCounts)}
        loading={loading} recordsLoading={recordsLoading} error={error} />}</div>
  </div>
}
