/** 项目经理专题容器；管理按需加载、取消请求、分页与项目记录更新弹窗，计算交给视图模型。 */
import { useCallback, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { BusinessWriteModal } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { writeBusinessResource, type BusinessWriteAction, type BusinessWriteValues } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { ProjectCardData } from './ProjectCardList.tsx'
import type { WorkbenchT } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { ManagementResource, ManagementResult, ManagementTab } from './project-management-model.ts'
import type { ProjectDetailTab } from './project-selection-viewmodel.ts'
import { loadProjectManagement, managementResourcePaged } from './project-management-source.ts'
import {
  managementColumns, managementFilter, managementOverview, managementProjectRecord, managementRows, managementSort, managementTotal,
} from './project-management-viewmodel.ts'
import { isProjectCreateResource, isProjectWriteResource, PROJECT_CREATE_LABELS, PROJECT_WRITE_LABELS,
  projectCreateAvailability, projectWriteAvailability, type ProjectWriteAvailability } from './project-write.ts'
import { projectBasicCreateAvailability, projectBasicUpdateAvailability } from './project-basic-write.ts'
import { ProjectManagementTable, ProjectOverviewScreen } from './ProjectManagementScreens.tsx'
import css from './project-management.module.css'

const resources: Readonly<Record<ManagementTab, readonly ManagementResource[]>> = {
  overview: ['overview'], tasks: ['tasks'], governance: ['risks', 'changes'], delivery: ['deliveries', 'acceptances'],
  risks: ['risks'], changes: ['changes'], deliveries: ['deliveries'], acceptances: ['acceptances'],
  milestones: ['milestones'], gates: ['gates'],
}
const labels: Readonly<Record<ManagementResource, string>> = {
  overview: '项目概览', tasks: '任务执行', risks: '风险台账', changes: '项目变更', deliveries: '交付记录', acceptances: '验收记录',
  milestones: '项目里程碑', gates: '项目门禁',
}
const emptyLabels: Readonly<Record<Exclude<ManagementResource, 'overview'>, string>> = {
  tasks: '任务', risks: '风险', changes: '变更', deliveries: '交付', acceptances: '验收', milestones: '里程碑', gates: '门禁',
}

/** 每个项目专题单独实例化，旧项目数据不会闪回覆盖当前项目。 */
export function ProjectManagementDetails({ card, tab, t, onTabChange, write = writeBusinessResource, onRefreshHome }: {
  readonly card: ProjectCardData
  readonly tab: ManagementTab
  readonly t: WorkbenchT
  readonly onTabChange: (tab: ProjectDetailTab) => void
  /** 写操作提交入口；测试可注入替身，默认经宿主同源写代理提交。 */
  readonly write?: typeof writeBusinessResource
  /** 项目主档新建或编辑成功后，在回执关闭时刷新工作台首页数据。 */
  readonly onRefreshHome?: (() => void) | undefined
}) {
  const [resource, setResource] = useState<ManagementResource>(resources[tab][0] ?? 'overview')
  const [page, setPage] = useState(1)
  const [result, setResult] = useState<ManagementResult>()
  const [reload, setReload] = useState(0)
  const [sort, setSort] = useState({ key: '', descending: false })
  const [writeAction, setWriteAction] = useState<BusinessWriteAction>()
  const [refreshHomePending, setRefreshHomePending] = useState(false)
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
  const requestWrite = useCallback((action: BusinessWriteAction) => { setWriteAction(action) }, [])
  const closeWrite = useCallback(() => {
    setWriteAction(undefined)
    if (refreshHomePending) {
      setRefreshHomePending(false)
      onRefreshHome?.()
    }
  }, [refreshHomePending, onRefreshHome])
  const submitWrite = useCallback(async (values: BusinessWriteValues): Promise<string> => {
    if (writeAction === undefined) throw new Error('没有可执行的写操作。')
    await write(writeAction.path, writeAction.method, writeAction.buildBody(values))
    if (writeAction.id.startsWith('project-basic:')) setRefreshHomePending(true)
    setReload(value => value + 1)
    return writeAction.successText
  }, [writeAction, write])
  const overviewActions = result === undefined || resource !== 'overview' ? undefined : (() => {
    const createEntry = projectBasicCreateAvailability(result.dictionaries)
    const updateEntry = projectBasicUpdateAvailability(managementProjectRecord(result), card.code, result.dictionaries)
    return <>
      {'action' in createEntry && <button type="button" className={css.primaryAction}
        onClick={() => { requestWrite(createEntry.action) }}>{createEntry.action.title}</button>}
      {'action' in updateEntry
        ? <button type="button" className={css.rowAction}
          onClick={() => { requestWrite(updateEntry.action) }}>{updateEntry.action.title}</button>
        : <span className={css.actionUnavailable} title={updateEntry.reason}>暂不可编辑项目</span>}
    </>
  })()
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
        {resource === 'overview' ? <ProjectOverviewScreen view={managementOverview(card, result)} onTabChange={onTabChange}
          actions={overviewActions} />
          : <ManagementTableContainer key={resource} resource={resource} projectCode={card.code} result={result} page={page}
            onPage={changePage} sortKey={sort.key} descending={sort.descending} onSort={sortBy} t={t}
            onRequestWrite={requestWrite} />}
      </>}
    {writeAction !== undefined && <BusinessWriteModal key={writeAction.id} action={writeAction} onClose={closeWrite}
      onSubmit={submitWrite} />}
  </div>
}

/** 分页接口只显示当前服务端页；完整列表在本地切页，避免截断后冒充全量。 */
function ManagementTableContainer({ resource, projectCode, result, page, onPage, sortKey, descending, onSort, t,
  onRequestWrite }: {
  readonly resource: Exclude<ManagementResource, 'overview'>
  readonly projectCode: string
  readonly result: ManagementResult
  readonly page: number
  readonly onPage: (page: number) => void
  readonly sortKey: string
  readonly descending: boolean
  readonly onSort: (key: string) => void
  readonly t: WorkbenchT
  readonly onRequestWrite: (action: BusinessWriteAction) => void
}) {
  const [localPage, setLocalPage] = useState(1)
  const [query, setQuery] = useState('')
  const paged = managementResourcePaged(resource)
  const allRows = managementRows(resource, result)
  const filtered = managementFilter(allRows, query)
  const rows = managementSort(filtered, sortKey, descending)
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
  const changeQuery = useCallback((value: string) => {
    setQuery(value)
    if (paged) onPage(1)
    else setLocalPage(1)
  }, [paged, onPage])
  const availability = new Map<string, ProjectWriteAvailability>()
  if (isProjectWriteResource(resource)) {
    for (const row of rows) {
      const entry = projectWriteAvailability(resource, projectCode, row.record, result.dictionaries)
      if (entry !== undefined) availability.set(row.key, entry)
    }
  }
  const hasUnavailable = [...availability.values()].some(entry => 'reason' in entry)
  let renderActions: ((key: number | string) => ReactNode) | undefined
  if (isProjectWriteResource(resource)) {
    const label = PROJECT_WRITE_LABELS[resource]
    renderActions = (key) => {
      const entry = availability.get(String(key))
      if (entry === undefined) return <span className={css.actionUnavailable}>暂不可办理</span>
      if ('reason' in entry) return <span className={css.actionUnavailable} title={entry.reason}
        aria-label={`暂不可办理：${entry.reason}`}>暂不可办理</span>
      return <button type="button" className={css.rowAction} title={entry.action.title}
        onClick={() => { onRequestWrite(entry.action) }}>{label}</button>
    }
  }
  let toolbar: ReactNode = undefined
  if (isProjectCreateResource(resource)) {
    const entry = projectCreateAvailability(resource, projectCode, result.dictionaries)
    toolbar = 'action' in entry
      ? <button type="button" className={css.primaryAction} onClick={() => { onRequestWrite(entry.action) }}>
        {PROJECT_CREATE_LABELS[resource]}
      </button>
      : <span className={css.actionUnavailable} title={entry.reason}>{PROJECT_CREATE_LABELS[resource]}暂不可用</span>
  }
  const trimmedQuery = query.trim()
  const emptyText = trimmedQuery === ''
    ? `当前项目暂无${emptyLabels[resource]}记录。`
    : '没有符合当前筛选条件的记录。'
  const emptyAction = trimmedQuery === ''
    ? undefined
    : <button type="button" className={css.rowAction} onClick={() => { changeQuery('') }}>清除筛选</button>
  const filterSummary = trimmedQuery === ''
    ? undefined
    : paged ? `当前页筛选后 ${rows.length} 条` : `筛选后 ${rows.length} / ${allRows.length} 条`
  const notices: string[] = []
  if (isProjectWriteResource(resource)) {
    notices.push(`可在此办理：${PROJECT_WRITE_LABELS[resource]}（编辑后需二次确认，成功回执后自动刷新当前项目数据；提交权限由后台校验）。`)
  }
  if (hasUnavailable) notices.push('部分记录信息不完整，暂不能办理更新；将鼠标悬停在“暂不可办理”上可查看原因。')
  return <ProjectManagementTable columns={managementColumns[resource]}
    rows={paged ? rows : rows.slice((localPage - 1) * 20, localPage * 20)}
    total={total} loaded={rows.length} page={currentPage} pageCount={count}
    canGoNext={count === undefined ? rows.length === 20 : currentPage < count} onPage={changePage}
    sortKey={sortKey} descending={descending} onSort={onSort} t={t} toolbar={toolbar}
    actionsLabel={renderActions === undefined ? undefined : '操作'} renderActions={renderActions}
    query={query} onQueryChange={changeQuery}
    filterHint="关键词与表头排序仅作用于当前已加载的记录。"
    filterSummary={filterSummary} emptyText={emptyText} emptyAction={emptyAction}
    notice={notices.length === 0 ? undefined : notices.join(' ')} />
}
