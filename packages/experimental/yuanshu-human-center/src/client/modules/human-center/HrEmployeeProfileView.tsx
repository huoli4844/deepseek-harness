/** 员工 360 视图：一页汇总员工主档、风险提示、生命周期、合同、试用、任职、变动、入职、离职、绩效与培训，按资源渐进加载。 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { BusinessReadError } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { HrDerivedFrame } from './HrDerivedFrame.tsx'
import { HrQuickActions } from './HrQuickActions.tsx'
import { useHrOpenRecord } from './hr-domain-navigation.tsx'
import { fetchAllHrRecords } from './hr-derived-source.ts'
import {
  filterHrEmployees, hrEmployeeDepartmentOptions, hrEmployeeProfileView, hrEmployeeStatusOptions,
} from './hr-employee-profile-viewmodel.ts'
import { beijingDateText } from './hr-workbench-viewmodel.ts'
import type { HrRecordRow, HrResourceSchema } from './hr-resource-model.ts'
import type { HrDerivedState } from './useHrDerivedRows.ts'
import css from './hr-employee-profile.module.css'

const RESOURCES = [
  'members', 'assignments', 'contracts', 'probation-reviews', 'employee-changes', 'onboarding-tasks',
  'offers', 'onboarding-verifications', 'medical-checks', 'background-checks',
  'offboardings', 'offboarding-tasks', 'performance-results', 'training-records',
] as const

/** 员工 360 列表分页大小，避免大租户一次性渲染全部员工。 */
const EMPLOYEE_PAGE_SIZE = 50

type ResourceLoadState = 'loading' | 'ready' | 'denied' | 'failure'
type ResourceStatusMap = Readonly<Record<string, ResourceLoadState>>

function initialStatuses(): Record<string, ResourceLoadState> {
  return Object.fromEntries(RESOURCES.map(resource => [resource, 'loading' as const]))
}

/** 员工主档尚未返回时的骨架占位，避免整页空白等待。 */
function ProfileSkeleton() {
  return <div className={css.layout} aria-busy="true" role="status" aria-label="正在读取员工档案">
    <aside className={css.sidebar}>
      <span className={css.skeletonInput} />
      {[0, 1, 2, 3, 4].map(index => <span key={index} className={css.skeletonLine} />)}
    </aside>
    <div className={css.detail}>
      <section className={css.card}>
        <span className={css.skeletonTitle} />
        <div className={css.skeletonGrid}>
          {[0, 1, 2, 3].map(index => <span key={index} className={css.skeletonLine} />)}
        </div>
      </section>
      <section className={css.card}>
        <span className={css.skeletonTitle} />
        <span className={css.skeletonLine} />
      </section>
    </div>
  </div>
}

/**
 * 读取并按员工展示 360 档案；员工主档先展示，其余分节逐资源填充，单个资源失败时隐藏该分节。
 * @param props - 当前人力 schema 映射、初始状态筛选与需聚焦的员工主键。
 * @returns 员工 360 视图。
 */
export function HrEmployeeProfileView({ schemaMap, initialStatus = '', initialSelectedKey }: {
  readonly schemaMap: Readonly<Record<string, HrResourceSchema>>
  /** 从首页 KPI 下钻时的初始状态筛选值。 */
  readonly initialStatus?: string | undefined
  /** 从待办或快捷入口直达时聚焦的员工主档标识。 */
  readonly initialSelectedKey?: string | undefined
}) {
  const [rows, setRows] = useState<Readonly<Record<string, readonly HrRecordRow[]>>>({})
  const [statuses, setStatuses] = useState<ResourceStatusMap>(initialStatuses)
  const [attempt, setAttempt] = useState(0)
  const [selectedKey, setSelectedKey] = useState<string | undefined>(initialSelectedKey)
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState(initialStatus)
  const [departmentFilter, setDepartmentFilter] = useState('')
  const [page, setPage] = useState(1)
  const [jumpPage, setJumpPage] = useState('')
  const today = useMemo(() => beijingDateText(), [])
  const openRecord = useHrOpenRecord()
  useEffect(() => {
    const controller = new AbortController()
    setRows({})
    setStatuses(initialStatuses())
    for (const resource of RESOURCES) {
      void fetchAllHrRecords(resource, controller.signal).then((records) => {
        if (controller.signal.aborted) return
        setRows(previous => ({ ...previous, [resource]: records }))
        setStatuses(previous => ({ ...previous, [resource]: 'ready' }))
      }).catch((error: unknown) => {
        if (controller.signal.aborted) return
        const denied = error instanceof BusinessReadError && (error.status === 401 || error.status === 403)
        setStatuses(previous => ({ ...previous, [resource]: denied ? 'denied' : 'failure' }))
      })
    }
    return () => { controller.abort() }
  }, [attempt])
  const reload = useCallback(() => { setAttempt(value => value + 1) }, [])
  const state: HrDerivedState = useMemo(() => {
    const values = RESOURCES.map(resource => statuses[resource] ?? 'loading')
    if (values.includes('ready')) return 'ready'
    if (values.includes('loading')) return 'loading'
    return values.includes('denied') ? 'denied' : 'failure'
  }, [statuses])
  const base = useMemo(() => hrEmployeeProfileView(rows, schemaMap, undefined, today), [rows, schemaMap, today])
  const statusOptions = useMemo(() => hrEmployeeStatusOptions(base.employees), [base.employees])
  const departmentOptions = useMemo(() => hrEmployeeDepartmentOptions(base.employees), [base.employees])
  const filtered = useMemo(() => filterHrEmployees(base.employees, {
    keyword: query, status: statusFilter, department: departmentFilter,
  }), [base.employees, query, statusFilter, departmentFilter])
  const totalPages = Math.max(1, Math.ceil(filtered.length / EMPLOYEE_PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const pageGroupStart = Math.floor((currentPage - 1) / 10) * 10 + 1
  const pageNumbers = Array.from({ length: Math.min(10, totalPages - pageGroupStart + 1) },
    (_, index) => pageGroupStart + index)
  const visibleEmployees = filtered.slice((currentPage - 1) * EMPLOYEE_PAGE_SIZE, currentPage * EMPLOYEE_PAGE_SIZE)
  const activeKey = filtered.some(employee => employee.key === selectedKey) ? selectedKey : visibleEmployees[0]?.key
  const changePage = useCallback((nextPage: number) => {
    setPage(Math.min(Math.max(1, nextPage), totalPages))
    setSelectedKey(undefined)
  }, [totalPages])
  const detail = useMemo(() => activeKey === undefined ? undefined
    : hrEmployeeProfileView(rows, schemaMap, activeKey, today).detail, [rows, schemaMap, activeKey, today])
  const memberState = statuses.members ?? 'loading'
  return <HrDerivedFrame title="员工 360" state={state} reload={reload} showContentWhileLoading
    description="按员工聚合主档、风险提示、劳动合同、试用评估、任职记录、员工变动、入职任务、离职交接、绩效结果与培训记录；在一页完成员工核对与下钻。">
    {memberState === 'loading'
      ? <ProfileSkeleton />
      : memberState !== 'ready'
        ? <p className={css.empty}>{memberState === 'denied'
          ? '当前账号没有读取员工主档的权限。' : '员工主档读取失败，请点击刷新重试。'}</p>
        : base.employees.length === 0
          ? <p className={css.empty}>暂无可展示的员工主档。</p>
          : <div className={css.layout}>
            <aside className={css.sidebar} aria-label="员工列表">
              <input className={css.search} type="search" aria-label="搜索员工" placeholder="按姓名、工号、部门或岗位搜索"
                value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); setSelectedKey(undefined) }} />
              <div className={css.filters}>
                <select className={css.filterSelect} aria-label="员工状态筛选" value={statusFilter}
                  onChange={(event) => { setStatusFilter(event.target.value); setPage(1); setSelectedKey(undefined) }}>
                  <option value="">全部状态</option>
                  {statusOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
                </select>
                <select className={css.filterSelect} aria-label="员工部门筛选" value={departmentFilter}
                  onChange={(event) => { setDepartmentFilter(event.target.value); setPage(1); setSelectedKey(undefined) }}>
                  <option value="">全部部门</option>
                  {departmentOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
                </select>
              </div>
              <p className={css.filterCount}>
                共 {base.employees.length} 人{filtered.length === base.employees.length ? '' : ` · 当前 ${filtered.length} 人`}
                {totalPages > 1 ? ` · 第 ${currentPage} / ${totalPages} 页` : ''}
              </p>
              {filtered.length === 0 ? <p className={css.empty}>没有匹配的员工。</p> : <ul className={css.list}>
                {visibleEmployees.map((employee) => {
                  const meta = [employee.employeeNo === '—' ? '' : employee.employeeNo, employee.department, employee.position, employee.status]
                    .filter(value => value !== '' && value !== '—').join(' · ')
                  return <li key={employee.key}>
                    <button type="button" className={css.employee}
                      aria-current={detail?.key === employee.key ? 'true' : undefined}
                      onClick={() => { setSelectedKey(employee.key) }}>
                      <span className={css.employeeName}>{employee.name}</span>
                      <span className={css.employeeMeta}>{meta === '' ? '—' : meta}</span>
                    </button>
                  </li>
                })}
              </ul>}
              {totalPages > 1 && <nav className={css.pager} aria-label="员工列表分页">
                <button type="button" className={css.pagerButton} disabled={currentPage <= 1}
                  onClick={() => { changePage(currentPage - 1) }}>上一页</button>
                {pageNumbers.map(number => <button type="button" key={number} className={css.pagerButton}
                  aria-label={`第 ${number} 页`} aria-current={number === currentPage ? 'page' : undefined}
                  data-active={number === currentPage ? 'true' : undefined}
                  onClick={() => { changePage(number) }}>{number}</button>)}
                <span>第 {currentPage} / {totalPages} 页</span>
                <button type="button" className={css.pagerButton} disabled={currentPage >= totalPages}
                  onClick={() => { changePage(currentPage + 1) }}>下一页</button>
                <span className={css.pagerJump}>
                  <input className={css.pagerInput} type="number" min={1} max={totalPages}
                    aria-label="跳转页码" placeholder="页码" value={jumpPage}
                    onChange={(event) => { setJumpPage(event.target.value) }} />
                  <button type="button" className={css.pagerButton} disabled={jumpPage.trim() === ''}
                    onClick={() => {
                      const target = Number(jumpPage)
                      if (!Number.isSafeInteger(target)) return
                      changePage(target)
                      setJumpPage('')
                    }}>跳转</button>
                </span>
              </nav>}
            </aside>
            <div className={css.detail}>
              {detail === undefined
                ? <p className={css.empty}>请选择员工查看档案。</p>
                : <>
                  <section className={css.card} aria-label="员工基本信息">
                    <header className={css.cardHeader}>
                      <h2>{detail.name}</h2>
                      <span className={css.status}>当前状态：{detail.status}</span>
                    </header>
                    <dl className={css.basics}>{detail.basics.map(item => <div key={item.label}>
                      <dt>{item.label}</dt><dd>{item.value}</dd>
                    </div>)}</dl>
                  </section>
                  <HrQuickActions title="快捷办理"
                    description={`围绕 ${detail.name} 发起转岗/调部门、绩效、试用、合同或离职流程；保存后自动刷新档案。`}
                    schemaMap={schemaMap} onSaved={reload}
                    actions={[
                      { id: 'transfer', label: '转岗/调部门', resource: 'employee-changes',
                        description: '发起调岗或部门调整申请，选择调入部门、岗位或直属主管，审批生效后完成调整。',
                        includeFields: ['employee_id', 'change_no', 'change_type', 'effective_date', 'target_department_id',
                          'target_position_id', 'target_job_grade', 'target_manager_user_id', 'target_monthly_salary_cents',
                          'contract_change_required', 'handover_notes'],
                        initialValues: { employee_id: detail.key, change_type: 'TRANSFER', effective_date: today },
                        initialLabels: { employee_id: detail.name } },
                      { id: 'performance-result', label: '录入绩效结果', resource: 'performance-results',
                        description: '按绩效周期录入校准分、绩效系数与反馈纪要。',
                        includeFields: ['employee_id', 'cycle_id', 'calibration_score', 'coefficient', 'calibration_reason',
                          'veto_flag', 'spread_warning', 'feedback_note'],
                        initialValues: { employee_id: detail.key }, initialLabels: { employee_id: detail.name } },
                      { id: 'probation-review', label: '新建试用评估', resource: 'probation-reviews',
                        description: '登记试用期评估编号、截止日期、评估结果与证据凭证。',
                        includeFields: ['employee_id', 'review_no', 'due_date', 'review_date', 'score', 'conclusion',
                          'evidence_ref', 'contract_id'],
                        initialValues: { employee_id: detail.key }, initialLabels: { employee_id: detail.name } },
                      { id: 'contract', label: '新建/续签合同', resource: 'contracts',
                        description: '登记劳动合同编号、起止日期、签署方式与续签次数。',
                        includeFields: ['employee_id', 'contract_no', 'contract_type', 'legal_entity_code', 'start_date',
                          'end_date', 'probation_start', 'probation_end', 'renewal_count', 'sign_method', 'signed_at'],
                        initialValues: { employee_id: detail.key }, initialLabels: { employee_id: detail.name } },
                      { id: 'offboarding', label: '发起离职', resource: 'offboardings',
                        description: '发起离职申请，登记离职类型、申请日期与最后工作日。',
                        includeFields: ['employee_id', 'offboarding_no', 'offboarding_type', 'applied_at', 'last_work_date',
                          'notice_days', 'legal_review_ref'],
                        initialValues: { employee_id: detail.key, offboarding_type: 'RESIGNATION', applied_at: today },
                        initialLabels: { employee_id: detail.name } },
                    ]} />
                  <section className={css.card} aria-label="员工风险提示">
                    <header className={css.cardHeader}>
                      <h2>风险与待办</h2>
                      <span>{detail.risks.length > 0 ? `${detail.risks.length} 项需跟进` : '暂无风险'}</span>
                    </header>
                    {detail.risks.length === 0
                      ? <p className={css.empty}>当前没有需要跟进的合同、试用、离职、入职或变动风险。</p>
                      : <ul className={css.risks}>
                        {detail.risks.map((risk) => {
                          const action = risk.action
                          return <li key={risk.key} className={css.risk} data-tone={risk.tone}>
                            <span className={css.riskLabel}>{risk.label}</span>
                            <span>{risk.detail}</span>
                            {openRecord !== undefined && action !== undefined
                              && <button type="button" className={css.riskAction}
                                onClick={() => { openRecord(action.resource, action.keyword, action.recordId) }}>
                                {action.label}
                              </button>}
                          </li>
                        })}
                      </ul>}
                  </section>
                  {detail.sections.every(section => statuses[section.resource] === 'ready' && section.rows.length === 0)
                    && <p className={css.empty}>暂无关联合同、试用评估、任职、变动、入职合规、离职、绩效或培训记录。</p>}
                  {detail.sections.map((section) => {
                    const load = statuses[section.resource] ?? 'loading'
                    if (load === 'failure' || load === 'denied') return null
                    if (load === 'ready' && section.rows.length === 0) return null
                    return <section key={section.id} className={css.card} aria-label={`员工${section.title}`}
                      aria-busy={load === 'loading'}>
                      <header className={css.cardHeader}>
                        <h2>{section.title}</h2>
                        <span>{load === 'loading' ? '加载中' : `${section.rows.length} 条`}</span>
                      </header>
                      {load === 'loading'
                        ? <div className={css.skeleton} role="status" aria-label={`正在读取${section.title}`}>
                          <span className={css.skeletonLine} /><span className={css.skeletonLine} />
                          <span className={css.skeletonLineShort} />
                        </div>
                        : section.rows.length === 0 ? <p className={css.empty}>{section.empty}</p>
                          : <ul className={css.records}>
                            {section.rows.map(record => <li key={record.key} className={css.record}>
                              <dl className={css.recordFields}>{record.fields.map(field => <div key={field.label}>
                                <dt>{field.label}</dt><dd>{field.value}</dd>
                              </div>)}</dl>
                              {openRecord !== undefined && <button type="button" className={css.openButton}
                                onClick={() => { openRecord(section.resource, record.keyword, record.recordId) }}>
                                查看{section.title}单据
                              </button>}
                            </li>)}
                          </ul>}
                    </section>
                  })}
                </>}
            </div>
          </div>}
  </HrDerivedFrame>
}
