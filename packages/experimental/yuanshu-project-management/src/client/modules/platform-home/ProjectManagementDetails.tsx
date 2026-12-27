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
import { managementColumns, managementOverview, managementRows, managementSort, managementTotal } from './project-management-viewmodel.ts'
import { isProjectCreateResource, isProjectWriteResource, PROJECT_CREATE_LABELS, PROJECT_WRITE_LABELS,
  projectCreateAvailability, projectWriteAvailability, type ProjectWriteAvailability } from './project-write.ts'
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

/** 每个项目专题单独实例化，旧项目数据不会闪回覆盖当前项目。 */
export function ProjectManagementDetails({ card, tab, t, onTabChange, write = writeBusinessResource }: {
  readonly card: ProjectCardData
  readonly tab: ManagementTab
  readonly t: WorkbenchT
  readonly onTabChange: (tab: ProjectDetailTab) => void
  /** 写操作提交入口；测试可注入替身，默认经宿主同源写代理提交。 */
  readonly write?: typeof writeBusinessResource
}) {
  const [resource, setResource] = useState<ManagementResource>(resources[tab][0] ?? 'overview')
  const [page, setPage] = useState(1)
  const [result, setResult] = useState<ManagementResult>()
  const [reload, setReload] = useState(0)
  const [sort, setSort] = useState({ key: '', descending: false })
  const [writeAction, setWriteAction] = useState<BusinessWriteAction>()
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
  const closeWrite = useCallback(() => { setWriteAction(undefined) }, [])
  const submitWrite = useCallback(async (values: BusinessWriteValues): Promise<string> => {
    if (writeAction === undefined) throw new Error('没有可执行的写操作。')
    await write(writeAction.path, writeAction.method, writeAction.buildBody(values))
    setReload(value => value + 1)
    return writeAction.successText
  }, [writeAction, write])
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
      if (entry === undefined) return <span className={css.actionUnavailable}>缺少字段</span>
      if ('reason' in entry) return <span className={css.actionUnavailable} title={entry.reason}>缺少字段</span>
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
      : <span className={css.actionUnavailable} title={entry.reason}>{PROJECT_CREATE_LABELS[resource]}不可用</span>
  }
  return <ProjectManagementTable columns={managementColumns[resource]}
    rows={paged ? rows : rows.slice((localPage - 1) * 20, localPage * 20)}
    total={total} loaded={rows.length} page={currentPage} pageCount={count}
    canGoNext={count === undefined ? rows.length === 20 : currentPage < count} onPage={changePage}
    sortKey={sortKey} descending={descending} onSort={onSort} t={t} toolbar={toolbar}
    actionsLabel={renderActions === undefined ? undefined : '操作'} renderActions={renderActions}
    notice={hasUnavailable ? '部分记录缺少更新所需的记录标识或必填字段，未提供写入口；悬停“缺少字段”可查看原因。' : undefined} />
}
