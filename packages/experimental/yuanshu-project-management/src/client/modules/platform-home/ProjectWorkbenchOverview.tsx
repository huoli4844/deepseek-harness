/** 项目总览页签：项目列表上方的新建入口与搜索筛选，所选项目的详情与阶段模板入口。 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { StageTemplateDraft } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { BusinessWriteModal, RecordPagination, pageWindow, writeBusinessResource } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { BusinessWriteAction, BusinessWriteValues, WorkbenchT } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { ProjectCardData } from './ProjectCardList.tsx'
import { ProjectCardList } from './ProjectCardList.tsx'
import { ProjectSelectionDetails } from './ProjectSelectionDetails.tsx'
import type { ProjectDetailTab } from './project-selection-viewmodel.ts'
import type { ProjectListFilter } from './project-navigation.ts'
import { filterProjects, projectFilterCounts, PROJECT_LIST_FILTERS } from './project-navigation.ts'
import { projectAssistantContext } from './project-workbench-viewmodel.ts'
import type { ProjectHome } from './project-home-model.ts'
import type { ProjectDictionaries } from './project-management-model.ts'
import { loadProjectDictionaries, PROJECT_BASIC_DICTIONARY_NAMES } from './project-management-source.ts'
import { projectBasicAction, projectBasicCreateAvailability } from './project-basic-write.ts'
import { MissingValue } from './ProjectWorkbenchParts.tsx'
import { ProjectAssistant } from './ProjectAssistant.tsx'
import css from './project-workbench.module.css'

const PROJECT_PROMPTS = ['汇总当前项目的进度、风险与交付', '生成本周项目周报草稿'] as const

/**
 * 渲染项目总览：项目列表复用项目卡、项目详情与阶段模板入口，并支持搜索、筛选与分页。
 * @param props - 本地化函数、首页数据、当前项目、详情页签、项目列表筛选状态与写操作提交入口。
 * @returns 项目总览页签内容。
 */
export function ProjectOverviewPanel({
  t, home, project, onSelectProject, projectTab, onProjectTabChange, projectFilter, onProjectFilterChange,
  onTemplateDraft, onAskAssistant, onRefreshHome, write = writeBusinessResource,
}: {
  readonly t: WorkbenchT
  readonly home: ProjectHome
  readonly project?: ProjectCardData | undefined
  readonly onSelectProject: (code: string) => void
  readonly projectTab: ProjectDetailTab
  readonly onProjectTabChange: (tab: ProjectDetailTab) => void
  readonly projectFilter: ProjectListFilter
  readonly onProjectFilterChange: (filter: ProjectListFilter) => void
  readonly onTemplateDraft?: StageTemplateDraft | undefined
  readonly onAskAssistant?: ((prompt: string) => void) | undefined
  readonly onRefreshHome?: (() => void) | undefined
  /** 新建项目提交入口；测试可注入替身，默认经宿主同源写代理提交。 */
  readonly write?: typeof writeBusinessResource
}) {
  const projects = home.projects ?? []
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const [dictionaries, setDictionaries] = useState<ProjectDictionaries>({})
  const [dictionaryReady, setDictionaryReady] = useState(false)
  const [writeAction, setWriteAction] = useState<BusinessWriteAction>()
  const [refreshHomePending, setRefreshHomePending] = useState(false)
  const detailRef = useRef<HTMLDivElement>(null)
  useEffect(() => { setPage(1) }, [projectFilter, query])
  useEffect(() => {
    const controller = new AbortController()
    void loadProjectDictionaries(PROJECT_BASIC_DICTIONARY_NAMES, controller.signal).then((data) => {
      if (controller.signal.aborted) return
      setDictionaries(data)
      setDictionaryReady(true)
    })
    return () => { controller.abort() }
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
    if (writeAction.id === 'project-basic:create') setRefreshHomePending(true)
    return writeAction.successText
  }, [writeAction, write])
  const createAction = projectBasicAction(projectBasicCreateAvailability(dictionaries))
  const selectAndReveal = useCallback((code: string) => {
    onSelectProject(code)
    // 项目卡与详情在长页面中可能相隔一屏，选中后直接滚动到详情便于立即查看。
    const node = detailRef.current
    if (node !== null && typeof node.scrollIntoView === 'function') {
      node.scrollIntoView({ block: 'start' })
    }
  }, [onSelectProject])
  const counts = useMemo(() => projectFilterCounts(projects), [projects])
  const filtered = useMemo(() => filterProjects(projects, projectFilter, query), [projects, projectFilter, query])
  const selectedVisible = project !== undefined && filtered.some(card => card.code === project.code)
  useEffect(() => {
    if (filtered.length === 0 || selectedVisible) return
    const first = filtered[0]
    if (first !== undefined) onSelectProject(first.code)
  }, [filtered, selectedVisible, onSelectProject])
  const range = pageWindow(filtered.length, page)
  const visibleCards = filtered.slice(range.start, range.end)
  const clearFilter = (): void => { setQuery(''); onProjectFilterChange('all'); setPage(1) }
  const changePage = useCallback((next: number) => {
    if (Number.isInteger(next) && next >= 1 && next <= range.pageCount) setPage(next)
  }, [range.pageCount])
  return <div className={css.stack}>
    <div className={css.listHeader}>
      <div className={css.listHeaderMain}>
        <h3>项目列表</h3>
        {home.projects !== undefined && <span className={css.muted}>共 {projects.length} 个项目</span>}
      </div>
      {createAction !== undefined && <button type="button" className={css.primaryAction} disabled={!dictionaryReady}
        title={dictionaryReady ? createAction.title : '正在加载项目字段字典'}
        onClick={() => { requestWrite(createAction) }}>{createAction.title}</button>}
    </div>
    {projects.length > 0
      ? <>
        <div className={css.listTools} aria-label="项目列表筛选">
          <label className={css.listSearch}>
            <span>搜索</span>
            <input type="search" aria-label="搜索项目" placeholder="按项目名称、编码或项目经理搜索"
              value={query} onChange={(event) => { setQuery(event.target.value) }} />
          </label>
          <div className={css.filterChips} role="group" aria-label="项目业务筛选">
            {PROJECT_LIST_FILTERS.map(item => <button type="button" key={item.id} className={css.filterChip}
              aria-pressed={projectFilter === item.id} onClick={() => { onProjectFilterChange(item.id) }}>
              {item.label}<small>{counts[item.id]}</small>
            </button>)}
          </div>
        </div>
        {filtered.length === 0
          ? <div className={css.missingBlock}>
            <p className={css.muted}>没有符合当前筛选条件的项目。</p>
            <button type="button" className={css.portfolioAction} onClick={clearFilter}>清除筛选</button>
          </div>
          : <>
            <ProjectCardList t={t} cards={visibleCards} selectedCode={project?.code ?? ''} onSelect={selectAndReveal} />
            {range.pageCount > 1 && <div className={`${css.paginationRow} ${css.listPagination}`}>
              <RecordPagination page={range.page} pageCount={range.pageCount}
                canGoNext={range.page < range.pageCount} resource="record" t={t} ariaLabel="项目列表分页"
                onPage={changePage} />
            </div>}
          </>}
      </>
      : home.rows.length > 0
        ? <ul className={css.fallbackCards} aria-label="项目列表">
          {home.rows.map((row, index) => <li key={index}>
            <strong>{row.title}</strong>{row.detail !== '' && <small>{row.detail}</small>}
          </li>)}
        </ul>
        : <div className={css.missingBlock}>
          <MissingValue status="pending" source="岗位工作台" />
          <p className={css.muted}>当前工作台暂未返回项目列表。</p>
        </div>}
    {project !== undefined && filtered.length > 0 && <div ref={detailRef} className={css.detailSection}>
      <ProjectAssistant title={`当前项目 ${project.code}`} prompts={PROJECT_PROMPTS}
        context={projectAssistantContext(project)} onAskAssistant={onAskAssistant} />
      <ProjectSelectionDetails t={t} card={project} tab={projectTab} onTabChange={onProjectTabChange}
        onTemplateDraft={onTemplateDraft} onRefreshHome={onRefreshHome} />
    </div>}
    {writeAction !== undefined && <BusinessWriteModal key={writeAction.id} action={writeAction}
      onClose={closeWrite} onSubmit={submitWrite} />}
  </div>
}
