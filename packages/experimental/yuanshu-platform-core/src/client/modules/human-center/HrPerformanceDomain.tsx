/** 绩效与培养业务域容器：统一周期选择、风险下钻筛选与五个办理视图/运行总览/台账。 */
import { useCallback, useMemo, useState } from 'react'
import type { ReactNode, Ref } from 'react'
import { HrDomainPage } from './HrDomainPage.tsx'
import type { HrDomainSection, HrDomainView } from './HrDomainPage.tsx'
import { HrPerformanceGoals } from './HrPerformanceGoals.tsx'
import { HrPerformanceOverview } from './HrPerformanceOverview.tsx'
import { HrPerformanceRecovery } from './HrPerformanceRecovery.tsx'
import { HrPerformanceReview } from './HrPerformanceReview.tsx'
import { HrPerformanceScoring } from './HrPerformanceScoring.tsx'
import { HrSuccessionBoard } from './HrSuccessionBoard.tsx'
import { fieldDisplay, rowId, scalarText } from './hr-derived-utils.ts'
import { PERFORMANCE_RISK_REVIEW_ISSUES } from './hr-performance-overview-viewmodel.ts'
import type { HrResourceGroup, HrResourceSchema } from './hr-resource-model.ts'
import type { HumanRecordCount } from './records-source.ts'
import { EMPTY_HR_VIEW_FILTER } from './hr-view-filter.ts'
import type { HrViewFilter } from './hr-view-filter.ts'
import { useHrOverviewRows } from './useHrOverviewRows.ts'

const CYCLE_RESOURCES = ['performance-cycles'] as const
const SCORING_VIEW = 'view:performance-scoring'
const GOALS_VIEW = 'view:performance-goals'
const REVIEW_VIEW = 'view:performance-review'
const RECOVERY_VIEW = 'view:performance-recovery'

/**
 * 展示绩效与培养域：业务域级周期选择、运行总览、办理视图与单据台账。
 * @param props - 业务域定义、分区/台账状态、受控视图、周期、schema 与助手回调。
 * @returns 绩效与培养业务域页面。
 */
export function HrPerformanceDomain({ group, section, onSectionChange, resource, onResourceChange,
  schemaMap, onAskAssistant, ledgerKeyword, ledgerNonce, counts, activeView: controlledView, onActiveViewChange,
  cycleId, onCycleChange, contentScrollRef }: {
  readonly group: HrResourceGroup
  readonly section: HrDomainSection
  readonly onSectionChange: (value: string) => void
  readonly resource: string
  readonly onResourceChange: (resource: string) => void
  readonly schemaMap: Readonly<Record<string, HrResourceSchema>>
  readonly onAskAssistant?: ((prompt: string) => void) | undefined
  readonly ledgerKeyword?: string | undefined
  readonly ledgerNonce?: number | undefined
  readonly counts?: readonly HumanRecordCount[] | undefined
  readonly activeView?: string | undefined
  readonly onActiveViewChange?: ((value: string) => void) | undefined
  readonly cycleId?: string | undefined
  readonly onCycleChange: (cycleId: string) => void
  readonly contentScrollRef?: Ref<HTMLDivElement> | undefined
}) {
  const { parts } = useHrOverviewRows(CYCLE_RESOURCES)
  const [localView, setLocalView] = useState(SCORING_VIEW)
  const [filters, setFilters] = useState<Readonly<Record<string, HrViewFilter>>>({})
  const activeView = controlledView ?? localView
  const changeView = useCallback((value: string) => {
    if (onActiveViewChange !== undefined) onActiveViewChange(value)
    else setLocalView(value)
  }, [onActiveViewChange])
  const cycleRows = parts['performance-cycles']?.state === 'ready' ? parts['performance-cycles'].rows : undefined
  const cycleOptions = useMemo(() => {
    if (cycleRows === undefined) return []
    return [...cycleRows].sort((left, right) => {
      const period = (scalarText(right.period) ?? '').localeCompare(scalarText(left.period) ?? '')
      return period !== 0 ? period : (scalarText(right.cycle_no) ?? '').localeCompare(scalarText(left.cycle_no) ?? '')
    }).flatMap((row) => {
      const id = rowId(row)
      if (id === undefined) return []
      const period = scalarText(row.period)?.slice(0, 7)
      const no = fieldDisplay(schemaMap['performance-cycles'], row, 'cycle_no') ?? `周期 #${id}`
      return [{ value: id, label: period === undefined || period === no ? no : `${period} · ${no}` }]
    })
  }, [cycleRows, schemaMap])
  const selectedCycleId = cycleOptions.length > 0
    ? (cycleOptions.find(option => option.value === cycleId)?.value ?? cycleOptions[0]?.value ?? '')
    : cycleId ?? ''
  const changeFilter = useCallback((viewId: string, next: HrViewFilter) => {
    setFilters((previous) => {
      if (next.keyword === '' && next.status === '' && !next.onlyAbnormal && next.issue === '') {
        const copy = { ...previous }
        Reflect.deleteProperty(copy, viewId)
        return copy
      }
      return { ...previous, [viewId]: next }
    })
  }, [])
  const changeScoringFilter = useCallback((next: HrViewFilter) => { changeFilter(SCORING_VIEW, next) }, [changeFilter])
  const changeGoalsFilter = useCallback((next: HrViewFilter) => { changeFilter(GOALS_VIEW, next) }, [changeFilter])
  const changeReviewFilter = useCallback((next: HrViewFilter) => { changeFilter(REVIEW_VIEW, next) }, [changeFilter])
  const changeRecoveryFilter = useCallback((next: HrViewFilter) => { changeFilter(RECOVERY_VIEW, next) }, [changeFilter])
  const openRisk = useCallback((riskKey: string) => {
    if (riskKey === 'appeals') { onResourceChange('performance-appeals'); onSectionChange('ledger'); return }
    if (riskKey === 'plans') { onResourceChange('improvement-plans'); onSectionChange('ledger'); return }
    const issue = PERFORMANCE_RISK_REVIEW_ISSUES[riskKey]
    if (issue === undefined) return
    setFilters(previous => ({ ...previous, [REVIEW_VIEW]: { ...EMPTY_HR_VIEW_FILTER, issue } }))
    changeView(REVIEW_VIEW)
    onSectionChange('views')
  }, [onResourceChange, onSectionChange, changeView])
  const headerControls: ReactNode = <label>绩效周期
    <select aria-label="选择绩效周期" value={selectedCycleId}
      onChange={(event) => { onCycleChange(event.currentTarget.value) }}>
      {cycleOptions.length === 0
        ? <option value="">{cycleRows === undefined ? '读取中…' : '暂无绩效周期'}</option>
        : cycleOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
    </select>
  </label>
  const cycleProp = selectedCycleId === '' ? undefined : selectedCycleId
  const overview = <HrPerformanceOverview counts={counts} schemaMap={schemaMap} cycleId={cycleProp}
    onOpenRisk={openRisk} />
  const views: readonly HrDomainView[] = [
    { id: SCORING_VIEW, label: '双维评分与调用关系', content: <HrPerformanceScoring schemaMap={schemaMap}
      cycleId={cycleProp} filter={filters[SCORING_VIEW] ?? EMPTY_HR_VIEW_FILTER} onFilterChange={changeScoringFilter} /> },
    { id: GOALS_VIEW, label: '月度目标与评分维度', content: <HrPerformanceGoals schemaMap={schemaMap}
      cycleId={cycleProp} filter={filters[GOALS_VIEW] ?? EMPTY_HR_VIEW_FILTER} onFilterChange={changeGoalsFilter} /> },
    { id: REVIEW_VIEW, label: '绩效结果确认', content: <HrPerformanceReview schemaMap={schemaMap}
      cycleId={cycleProp} filter={filters[REVIEW_VIEW] ?? EMPTY_HR_VIEW_FILTER} onFilterChange={changeReviewFilter} /> },
    { id: RECOVERY_VIEW, label: '改进任务与补救补发', content: <HrPerformanceRecovery schemaMap={schemaMap}
      filter={filters[RECOVERY_VIEW] ?? EMPTY_HR_VIEW_FILTER} onFilterChange={changeRecoveryFilter} /> },
    { id: 'view:succession-board', label: '关键岗位继任看板', content: <HrSuccessionBoard schemaMap={schemaMap} /> },
  ]
  return <HrDomainPage group={group} section={section} onSectionChange={onSectionChange}
    overview={overview} views={views} activeView={activeView} onActiveViewChange={changeView}
    resource={resource} onResourceChange={onResourceChange} schemaMap={schemaMap}
    onAskAssistant={onAskAssistant} ledgerKeyword={ledgerKeyword} ledgerNonce={ledgerNonce}
    contentScrollRef={contentScrollRef} headerControls={headerControls} />
}
