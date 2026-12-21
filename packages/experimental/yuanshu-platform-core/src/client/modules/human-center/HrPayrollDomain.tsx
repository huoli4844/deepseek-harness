/** 薪酬核算业务域容器：统一薪酬周期选择、风险下钻筛选与运行总览/办理视图/台账。 */
import { useCallback, useMemo, useState } from 'react'
import type { ReactNode, Ref } from 'react'
import { HrDomainPage } from './HrDomainPage.tsx'
import type { HrDomainSection, HrDomainView } from './HrDomainPage.tsx'
import { HrPayrollBlockers } from './HrPayrollBlockers.tsx'
import { HrPayrollComponents } from './HrPayrollComponents.tsx'
import { HrPayrollOverview } from './HrPayrollOverview.tsx'
import { HrPayrollSheet } from './HrPayrollSheet.tsx'
import { scalarText } from './hr-derived-utils.ts'
import { PAYROLL_RISK_BLOCKER_ISSUES } from './hr-payroll-overview-viewmodel.ts'
import type { HrResourceGroup, HrResourceSchema } from './hr-resource-model.ts'
import { EMPTY_HR_VIEW_FILTER } from './hr-view-filter.ts'
import type { HrViewFilter } from './hr-view-filter.ts'
import { useHrOverviewRows } from './useHrOverviewRows.ts'

const RUN_RESOURCES = ['payroll-runs'] as const
const SHEET_VIEW = 'view:payroll-sheet'
const BLOCKERS_VIEW = 'view:payroll-blockers'
const COMPONENTS_VIEW = 'view:payroll-components'

/**
 * 展示薪酬核算域：业务域级周期选择、运行总览、办理视图与单据台账。
 * @param props - 业务域定义、分区/台账状态、受控视图、周期、schema 与助手回调。
 * @returns 薪酬核算业务域页面。
 */
export function HrPayrollDomain({ group, section, onSectionChange, resource, onResourceChange,
  schemaMap, onAskAssistant, ledgerKeyword, ledgerNonce, activeView: controlledView, onActiveViewChange,
  period, onPeriodChange, contentScrollRef }: {
  readonly group: HrResourceGroup
  readonly section: HrDomainSection
  readonly onSectionChange: (value: string) => void
  readonly resource: string
  readonly onResourceChange: (resource: string) => void
  readonly schemaMap: Readonly<Record<string, HrResourceSchema>>
  readonly onAskAssistant?: ((prompt: string) => void) | undefined
  readonly ledgerKeyword?: string | undefined
  readonly ledgerNonce?: number | undefined
  readonly activeView?: string | undefined
  readonly onActiveViewChange?: ((value: string) => void) | undefined
  readonly period?: string | undefined
  readonly onPeriodChange: (period: string) => void
  readonly contentScrollRef?: Ref<HTMLDivElement> | undefined
}) {
  const { parts } = useHrOverviewRows(RUN_RESOURCES)
  const [localView, setLocalView] = useState(SHEET_VIEW)
  const [filters, setFilters] = useState<Readonly<Record<string, HrViewFilter>>>({})
  const activeView = controlledView ?? localView
  const changeView = useCallback((value: string) => {
    if (onActiveViewChange !== undefined) onActiveViewChange(value)
    else setLocalView(value)
  }, [onActiveViewChange])
  const runRows = parts['payroll-runs']?.state === 'ready' ? parts['payroll-runs'].rows : undefined
  const periods = useMemo(() => {
    if (runRows === undefined) return []
    return [...new Set(runRows.flatMap((row) => {
      const value = scalarText(row.period)?.slice(0, 7)
      return value === undefined ? [] : [value]
    }))].sort((left, right) => right.localeCompare(left))
  }, [runRows])
  const selectedPeriod = periods.length > 0
    ? (periods.find(option => option === period) ?? periods[0] ?? '')
    : period ?? ''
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
  const changeSheetFilter = useCallback((next: HrViewFilter) => { changeFilter(SHEET_VIEW, next) }, [changeFilter])
  const changeBlockersFilter = useCallback((next: HrViewFilter) => { changeFilter(BLOCKERS_VIEW, next) }, [changeFilter])
  const changeComponentsFilter = useCallback((next: HrViewFilter) => { changeFilter(COMPONENTS_VIEW, next) }, [changeFilter])
  const openRisk = useCallback((riskKey: string) => {
    const issue = PAYROLL_RISK_BLOCKER_ISSUES[riskKey]
    if (issue === undefined) return
    setFilters(previous => ({ ...previous, [BLOCKERS_VIEW]: { ...EMPTY_HR_VIEW_FILTER, issue } }))
    changeView(BLOCKERS_VIEW)
    onSectionChange('views')
  }, [changeView, onSectionChange])
  const headerControls: ReactNode = <label>薪酬周期
    <select aria-label="选择薪酬周期" value={selectedPeriod}
      onChange={(event) => { onPeriodChange(event.currentTarget.value) }}>
      {periods.length === 0
        ? <option value="">{runRows === undefined ? '读取中…' : '暂无工资批次'}</option>
        : periods.map(option => <option key={option} value={option}>{option}</option>)}
    </select>
  </label>
  const periodProp = selectedPeriod === '' ? undefined : selectedPeriod
  const overview = <HrPayrollOverview schemaMap={schemaMap} period={periodProp} onOpenRisk={openRisk} />
  const views: readonly HrDomainView[] = [
    { id: SHEET_VIEW, label: '工资表明细', content: <HrPayrollSheet schemaMap={schemaMap} period={periodProp}
      filter={filters[SHEET_VIEW] ?? EMPTY_HR_VIEW_FILTER} onFilterChange={changeSheetFilter} /> },
    { id: BLOCKERS_VIEW, label: '发薪前校验', content: <HrPayrollBlockers schemaMap={schemaMap} period={periodProp}
      filter={filters[BLOCKERS_VIEW] ?? EMPTY_HR_VIEW_FILTER} onFilterChange={changeBlockersFilter} /> },
    { id: COMPONENTS_VIEW, label: '薪酬科目明细', content: <HrPayrollComponents schemaMap={schemaMap} period={periodProp}
      filter={filters[COMPONENTS_VIEW] ?? EMPTY_HR_VIEW_FILTER} onFilterChange={changeComponentsFilter} /> },
  ]
  return <HrDomainPage group={group} section={section} onSectionChange={onSectionChange}
    overview={overview} views={views} activeView={activeView} onActiveViewChange={changeView}
    resource={resource} onResourceChange={onResourceChange} schemaMap={schemaMap}
    onAskAssistant={onAskAssistant} ledgerKeyword={ledgerKeyword} ledgerNonce={ledgerNonce}
    contentScrollRef={contentScrollRef} headerControls={headerControls} />
}
