/** 项目经理专题容器；管理按需加载、取消请求和分页，计算交给视图模型。 */
import { useCallback, useEffect, useState } from 'react'
import type { ProjectCardData } from './ProjectCardList.tsx'
import type { WorkbenchT } from '../../app/page-api.ts'
import type { ManagementResource, ManagementResult, ManagementTab } from './project-management-model.ts'
import type { ProjectDetailTab } from './project-selection-viewmodel.ts'
import { loadProjectManagement, managementResourcePaged } from './project-management-source.ts'
import { managementColumns, managementOverview, managementRows, managementSort, managementTotal } from './project-management-viewmodel.ts'
import { ProjectManagementTable, ProjectOverviewScreen } from './ProjectManagementScreens.tsx'
import css from './project-management.module.css'

const resources: Readonly<Record<ManagementTab, readonly ManagementResource[]>> = {
  overview: ['overview'], tasks: ['tasks'], governance: ['risks', 'changes'], delivery: ['deliveries', 'acceptances'],
}
const labels: Readonly<Record<ManagementResource, string>> = {
  overview: '项目概览', tasks: '任务执行', risks: '风险台账', changes: '项目变更', deliveries: '交付记录', acceptances: '验收记录',
}

/** 每个项目专题单独实例化，旧项目数据不会闪回覆盖当前项目。 */
export function ProjectManagementDetails({ card, tab, t, onTabChange }: {
  readonly card: ProjectCardData
  readonly tab: ManagementTab
  readonly t: WorkbenchT
  readonly onTabChange: (tab: ProjectDetailTab) => void
}) {
  const [resource, setResource] = useState<ManagementResource>(resources[tab][0] ?? 'overview')
  const [page, setPage] = useState(1)
  const [result, setResult] = useState<ManagementResult>()
  const [reload, setReload] = useState(0)
  const [sort, setSort] = useState({ key: '', descending: false })
  useEffect(() => {
    const controller = new AbortController()
    setResult(undefined)
    void loadProjectManagement(card.code, resource, page, controller.signal).then((data) => {
      if (!controller.signal.aborted) setResult(data)
    })
    return () => { controller.abort() }
  }, [card.code, resource, page, reload])
  const changePage = useCallback((next: number) => {
    if (Number.isInteger(next) && next >= 1) setPage(next)
  }, [])
  const sortBy = useCallback((key: string) => {
    setSort(previous => ({ key, descending: previous.key === key && !previous.descending }))
  }, [])
  return <div className={css.container}>
    {resources[tab].length > 1 && <div className={css.switcher} aria-label="管理专题">
      {resources[tab].map(key => <button type="button" key={key} aria-pressed={resource === key} onClick={() => {
        setResource(key); setPage(1); setSort({ key: '', descending: false }); setResult(undefined)
      }}>{labels[key]}</button>)}
    </div>}
    {result === undefined ? <p role="status">正在加载项目数据…</p> : result.error !== undefined
      ? <div role="alert"><p>{result.error}</p><button type="button" onClick={() => { setReload(value => value + 1) }}>重试</button></div>
      : <>
        {result.financeError && <p role="status">{result.financeError}</p>}
        {result.dictionaryError && <p role="status">部分状态字典暂不可用，未能解释的值已明确标记。</p>}
        {resource === 'overview' ? <ProjectOverviewScreen view={managementOverview(card, result)} onTabChange={onTabChange} />
          : <ManagementTableContainer key={resource} resource={resource} result={result} page={page}
            onPage={changePage} sortKey={sort.key} descending={sort.descending} onSort={sortBy} t={t} />}
      </>}
  </div>
}

/** 分页接口只显示当前服务端页；完整列表在本地切页，避免截断后冒充全量。 */
function ManagementTableContainer({ resource, result, page, onPage, sortKey, descending, onSort, t }: {
  readonly resource: Exclude<ManagementResource, 'overview'>
  readonly result: ManagementResult
  readonly page: number
  readonly onPage: (page: number) => void
  readonly sortKey: string
  readonly descending: boolean
  readonly onSort: (key: string) => void
  readonly t: WorkbenchT
}) {
  const [localPage, setLocalPage] = useState(1)
  const paged = managementResourcePaged(resource)
  const rows = managementSort(managementRows(resource, result), sortKey, descending)
  const total = managementTotal(result.data)
  const currentPage = paged ? page : localPage
  const count = paged
    ? total === undefined ? undefined : Math.max(1, Math.ceil(total / 20))
    : Math.max(1, Math.ceil(rows.length / 20))
  const changePage = useCallback((next: number) => {
    if (!Number.isInteger(next) || next < 1 || (count !== undefined && next > count)) return
    if (paged) onPage(next)
    else setLocalPage(next)
  }, [paged, onPage, count])
  return <ProjectManagementTable columns={managementColumns[resource]}
    rows={paged ? rows : rows.slice((localPage - 1) * 20, localPage * 20)}
    total={total} loaded={rows.length} page={currentPage} pageCount={count}
    canGoNext={count === undefined ? rows.length === 20 : currentPage < count} onPage={changePage}
    sortKey={sortKey} descending={descending} onSort={onSort} t={t} />
}
