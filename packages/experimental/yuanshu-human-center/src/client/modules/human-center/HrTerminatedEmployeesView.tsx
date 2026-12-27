/** 离职人员名单视图：按生命周期状态汇总已离职与离职办理中人员，并展示部门岗位与关联离职单。 */
import { useCallback, useMemo, useState } from 'react'
import { ListPagination, pageWindow } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { HrDerivedFrame } from './HrDerivedFrame.tsx'
import { useHrOpenRecord } from './hr-domain-navigation.tsx'
import { localDateText } from './hr-derived-utils.ts'
import {
  filterHrExitEmployees, hrExitEmployeeRows, hrExitEmployeeSummary, type HrExitEmployeeStatus,
} from './hr-exit-employees-viewmodel.ts'
import type { HrResourceSchema } from './hr-resource-model.ts'
import { useHrDerivedRows } from './useHrDerivedRows.ts'
import css from './hr-derived-views.module.css'

const RESOURCES = ['lifecycle', 'members', 'offboardings'] as const

/**
 * 展示离职人员清单与汇总指标，支持按姓名、工号、部门、岗位或离职单号搜索和按离职状态筛选。
 * @param props - 人力 schema 映射与可选的今天日期。
 * @returns 离职人员名单视图。
 */
export function HrTerminatedEmployeesView({ schemaMap, today, initialStatus = 'all' }: {
  readonly schemaMap: Readonly<Record<string, HrResourceSchema>>
  readonly today?: string | undefined
  /** 从首页 KPI 下钻时的初始离职状态筛选。 */
  readonly initialStatus?: HrExitEmployeeStatus | undefined
}) {
  const { state, rows, reload } = useHrDerivedRows(RESOURCES)
  const openRecord = useHrOpenRecord()
  const [keyword, setKeyword] = useState('')
  const [status, setStatus] = useState<HrExitEmployeeStatus>(initialStatus)
  const [page, setPage] = useState(1)
  const todayText = today ?? localDateText()
  const all = useMemo(() => hrExitEmployeeRows(
    rows.lifecycle ?? [], rows.members ?? [], rows.offboardings ?? [], schemaMap), [rows, schemaMap])
  const summary = useMemo(() => hrExitEmployeeSummary(all, todayText), [all, todayText])
  const filtered = useMemo(() => filterHrExitEmployees(all, { keyword, status }), [all, keyword, status])
  const range = pageWindow(filtered.length, page)
  const pageRows = filtered.slice(range.start, range.end)
  const changePage = useCallback((next: number) => { setPage(next) }, [])
  return <HrDerivedFrame title="离职人员" state={state} reload={reload}
    description="按员工生命周期状态汇总已离职与离职办理中人员，关联员工主档的部门岗位与离职单；离职日期以生命周期记录为准。">
    {all.length === 0 ? <p className={css.message}>暂无可展示的离职人员。</p> : <>
      <div className={css.statGrid}>
        <div className={css.stat}><span>离职人员</span><strong>{summary.total}</strong><small>已离职与离职办理中合计</small></div>
        <div className={css.stat}><span>已离职</span><strong>{summary.terminated}</strong><small>生命周期状态为已离职</small></div>
        <div className={css.stat}><span>离职办理中</span><strong>{summary.resigning}</strong><small>生命周期状态为离职办理中</small></div>
        <div className={css.stat}><span>本月离职</span><strong>{summary.monthly}</strong><small>离职日期在本月内</small></div>
      </div>
      <section className={css.panel} aria-label="离职人员名单">
        <div className={css.toolbar}>
          <label>关键字
            <input type="search" aria-label="搜索离职人员" placeholder="姓名、工号、部门或离职单号"
              value={keyword} onChange={(event) => { setKeyword(event.target.value); setPage(1) }} />
          </label>
          <label>状态
            <select aria-label="离职人员状态" value={status}
              onChange={(event) => { setStatus(event.target.value as HrExitEmployeeStatus); setPage(1) }}>
              <option value="all">全部</option>
              <option value="terminated">已离职</option>
              <option value="resigning">离职办理中</option>
            </select>
          </label>
          <span className={css.hint}>共 {filtered.length} 人</span>
        </div>
        {filtered.length === 0 ? <p className={css.hint}>没有匹配的离职人员。</p> : <>
          <div className={css.tableWrap}>
            <table className={css.table}>
              <thead><tr>
                <th>姓名</th><th>工号</th><th>部门</th><th>岗位</th><th>用工类型</th><th>入职日期</th>
                <th>离职日期</th><th>离职单</th><th>状态</th>
                {openRecord !== undefined && <th>操作</th>}
              </tr></thead>
              <tbody>{pageRows.map(row => <tr key={row.key}>
                <td>{row.name}</td><td>{row.employeeNo}</td><td>{row.department}</td><td>{row.position}</td>
                <td>{row.employmentType}</td><td>{row.onboardDate}</td><td>{row.terminatedDate}</td>
                <td>{row.offboardingNo === '—' ? <span className={css.cellMuted}>未关联</span>
                  : <div className={css.cellStack}><span>{row.offboardingNo}</span>
                    <span className={css.cellMuted}>{row.offboardingStatus}</span></div>}</td>
                <td><span className={css.tag} data-tone={row.statusValue === 'TERMINATED' ? 'accent' : 'warn'}>
                  {row.statusLabel}</span></td>
                {openRecord !== undefined && <td>{row.offboardingKeyword === '' ? <span className={css.cellMuted}>—</span>
                  : <button type="button" className={css.actionButton}
                    onClick={() => { openRecord('offboardings', row.offboardingKeyword) }}>查看离职单</button>}</td>}
              </tr>)}</tbody>
            </table>
          </div>
          <ListPagination page={range.page} pageCount={range.pageCount} onPage={changePage} ariaLabel="离职人员分页" />
        </>}
      </section>
    </>}
  </HrDerivedFrame>
}
