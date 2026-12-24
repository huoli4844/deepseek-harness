/** 员工档案视图：一页汇总员工主档、生命周期、合同、试用、任职、变动与入职任务，按资源渐进加载。 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { BusinessReadError } from '../../shared/business-read.ts'
import { HrDerivedFrame } from './HrDerivedFrame.tsx'
import { useHrOpenRecord } from './hr-domain-navigation.tsx'
import { fetchAllHrRecords } from './hr-derived-source.ts'
import {
  filterHrEmployees, hrEmployeeDepartmentOptions, hrEmployeeProfileView, hrEmployeeStatusOptions,
} from './hr-employee-profile-viewmodel.ts'
import type { HrRecordRow, HrResourceSchema } from './hr-resource-model.ts'
import type { HrDerivedState } from './useHrDerivedRows.ts'
import css from './hr-employee-profile.module.css'

const RESOURCES = [
  'members', 'assignments', 'contracts', 'probation-reviews', 'employee-changes', 'onboarding-tasks',
] as const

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
 * @param props - 当前人力 schema 映射。
 * @returns 员工档案视图。
 */
export function HrEmployeeProfileView({ schemaMap, initialStatus = '' }: {
  readonly schemaMap: Readonly<Record<string, HrResourceSchema>>
  /** 从首页 KPI 下钻时的初始状态筛选值。 */
  readonly initialStatus?: string | undefined
}) {
  const [rows, setRows] = useState<Readonly<Record<string, readonly HrRecordRow[]>>>({})
  const [statuses, setStatuses] = useState<ResourceStatusMap>(initialStatuses)
  const [attempt, setAttempt] = useState(0)
  const [selectedKey, setSelectedKey] = useState<string>()
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState(initialStatus)
  const [departmentFilter, setDepartmentFilter] = useState('')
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
  const base = useMemo(() => hrEmployeeProfileView(rows, schemaMap, undefined), [rows, schemaMap])
  const statusOptions = useMemo(() => hrEmployeeStatusOptions(base.employees), [base.employees])
  const departmentOptions = useMemo(() => hrEmployeeDepartmentOptions(base.employees), [base.employees])
  const filtered = useMemo(() => filterHrEmployees(base.employees, {
    keyword: query, status: statusFilter, department: departmentFilter,
  }), [base.employees, query, statusFilter, departmentFilter])
  const activeKey = filtered.some(employee => employee.key === selectedKey) ? selectedKey : filtered[0]?.key
  const detail = useMemo(() => activeKey === undefined ? undefined
    : hrEmployeeProfileView(rows, schemaMap, activeKey).detail, [rows, schemaMap, activeKey])
  const memberState = statuses.members ?? 'loading'
  return <HrDerivedFrame title="员工档案" state={state} reload={reload} showContentWhileLoading
    description="按员工聚合主档、生命周期、劳动合同、试用评估、任职记录、员工变动与入职任务；在一页完成员工核对与下钻。">
    {memberState === 'loading'
      ? <ProfileSkeleton />
      : memberState !== 'ready'
        ? <p className={css.empty}>{memberState === 'denied'
          ? '当前账号没有读取员工主档的权限。' : '员工主档读取失败，请点击刷新重试。'}</p>
        : base.employees.length === 0
          ? <p className={css.empty}>暂无可展示的员工主档。</p>
          : <div className={css.layout}>
            <aside className={css.sidebar} aria-label="员工列表">
              <input className={css.search} type="search" aria-label="搜索员工" placeholder="按姓名或部门搜索"
                value={query} onChange={(event) => { setQuery(event.target.value) }} />
              <div className={css.filters}>
                <select className={css.filterSelect} aria-label="员工状态筛选" value={statusFilter}
                  onChange={(event) => { setStatusFilter(event.target.value); setSelectedKey(undefined) }}>
                  <option value="">全部状态</option>
                  {statusOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
                </select>
                <select className={css.filterSelect} aria-label="员工部门筛选" value={departmentFilter}
                  onChange={(event) => { setDepartmentFilter(event.target.value); setSelectedKey(undefined) }}>
                  <option value="">全部部门</option>
                  {departmentOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
                </select>
              </div>
              <p className={css.filterCount}>
                共 {base.employees.length} 人{filtered.length === base.employees.length ? '' : ` · 当前 ${filtered.length} 人`}
              </p>
              {filtered.length === 0 ? <p className={css.empty}>没有匹配的员工。</p> : <ul className={css.list}>
                {filtered.map((employee) => {
                  const meta = [employee.department, employee.status].filter(value => value !== '—').join(' · ')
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
                  {detail.sections.every(section => statuses[section.resource] === 'ready' && section.rows.length === 0)
                    && <p className={css.empty}>暂无关联合同、试用评估、任职、变动或入职任务记录。</p>}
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
                                onClick={() => { openRecord(section.resource, record.keyword) }}>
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
