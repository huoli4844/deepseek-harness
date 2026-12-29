/** 文档与流程页签：项目文档复用阶段模板，受控文档读取真实分页，SOP 复用项目标准流程。 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import type { StageTemplateDraft } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { ProjectTemplateBrowser } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { WorkbenchT } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { ManagementTabs } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { ProjectCardData } from './ProjectCardList.tsx'
import { managementSort } from './project-management-viewmodel.ts'
import { ProjectManagementTable } from './ProjectManagementScreens.tsx'
import {
  CONTROLLED_DOCUMENTS_PAGE_SIZE, loadControlledDocuments,
} from './project-workbench-source.ts'
import type { ControlledDocumentsResult, DocsView } from './project-workbench-model.ts'
import {
  controlledDocumentColumns, controlledDocumentPageCount, controlledDocumentRows,
} from './project-workbench-viewmodel.ts'
import { NoProjectNotice, ProjectPicker, ProjectSopPanel } from './ProjectWorkbenchResources.tsx'
import css from './project-workbench.module.css'

const VIEWS = [
  { id: 'documents', label: '项目文档' },
  { id: 'controlled', label: '受控文档' },
  { id: 'sop', label: 'SOP 与流程' },
] as const

/** 文档与流程页签属性。 */
interface DocsProps {
  readonly t: WorkbenchT
  readonly projects: readonly ProjectCardData[]
  readonly project?: ProjectCardData | undefined
  readonly onSelectProject: (code: string) => void
  readonly onTemplateDraft?: StageTemplateDraft | undefined
  readonly view: DocsView
  readonly onViewChange: (view: DocsView) => void
}

/** 阶段取项目已有枚举翻译，未知阶段保留正式原值。 */
function stageLabel(card: ProjectCardData, t: WorkbenchT): string {
  switch (card.stage) {
    case 'initiation': return t('prj.stage.initiation')
    case 'planning': return t('prj.stage.planning')
    case 'design': return t('prj.stage.design')
    case 'execution': return t('prj.stage.execution')
    case 'monitoring': return t('prj.stage.monitoring')
    case 'acceptance': return t('prj.stage.acceptance')
    case 'closure': return t('prj.stage.closure')
    default: return card.stage
  }
}

/**
 * 渲染项目文档模板子页：复用现有阶段模板浏览器。
 * @param props - 本地化函数、当前项目与阶段草稿回调。
 * @returns 项目文档模板内容或空项目说明。
 */
function ProjectDocumentsPanel({ t, project, onTemplateDraft }: {
  readonly t: WorkbenchT
  readonly project?: ProjectCardData | undefined
  readonly onTemplateDraft?: StageTemplateDraft | undefined
}) {
  if (project === undefined) {
    return <NoProjectNotice label="当前工作台暂未返回项目列表，无法选择项目查看项目文档模板。" />
  }
  return <ProjectTemplateBrowser key={project.code}
    project={{ code: project.code, name: project.name, stage: stageLabel(project, t) }}
    onStageDraft={onTemplateDraft} />
}

/**
 * 渲染受控文档子页：按关键字与页码读取受控文档，仅展示已核实的编号与名称。
 * @param props - 本地化函数。
 * @returns 带搜索与分页的受控文档列表。
 */
function ControlledDocumentsPanel({ t }: { readonly t: WorkbenchT }) {
  const [keyword, setKeyword] = useState('')
  const [applied, setApplied] = useState('')
  const [page, setPage] = useState(1)
  const [reload, setReload] = useState(0)
  const [result, setResult] = useState<ControlledDocumentsResult>()
  const [sort, setSort] = useState({ key: '', descending: false })
  useEffect(() => {
    const controller = new AbortController()
    setResult(undefined)
    void loadControlledDocuments(applied, page, controller.signal).then((data) => {
      if (!controller.signal.aborted) setResult(data)
    })
    return () => { controller.abort() }
  }, [applied, page, reload])
  const rows = useMemo(() => managementSort(controlledDocumentRows(result), sort.key, sort.descending),
    [result, sort])
  const total = result?.total
  const pageCount = controlledDocumentPageCount(total)
  const changePage = useCallback((next: number) => {
    if (!Number.isInteger(next) || next < 1 || (pageCount !== undefined && next > pageCount)) return
    setPage(next)
  }, [pageCount])
  const sortBy = useCallback((key: string) => {
    setSort(previous => ({ key, descending: previous.key === key && !previous.descending }))
  }, [])
  return <div className={css.stack}>
    <form className={css.searchRow} aria-label="受控文档搜索" onSubmit={(event) => {
      event.preventDefault()
      setPage(1)
      setApplied(keyword.trim())
      setSort({ key: '', descending: false })
    }}>
      <input aria-label="受控文档关键字" placeholder="按文档编号或名称搜索…" value={keyword}
        onChange={(event) => { setKeyword(event.target.value) }} />
      <button type="submit">查询</button>
      <span className={css.muted}>当前展示文档编号与名称；版本与状态信息暂未开放。</span>
    </form>
    {result === undefined
      ? <p role="status" className={css.muted}>正在加载受控文档…</p>
      : result.error !== undefined
        ? <div role="alert" className={css.notice}>
          <p className={css.noticeText}>{result.error}</p>
          <button type="button" className={css.assistantSend} onClick={() => { setReload(value => value + 1) }}>重试</button>
        </div>
        : <ProjectManagementTable columns={controlledDocumentColumns} rows={rows} total={total}
          loaded={rows.length} page={page} pageCount={pageCount} emptyText="当前没有符合条件的受控文档。"
          canGoNext={pageCount === undefined ? rows.length === CONTROLLED_DOCUMENTS_PAGE_SIZE : page < pageCount}
          onPage={changePage} sortKey={sort.key} descending={sort.descending} onSort={sortBy} t={t} />}
  </div>
}

/**
 * 渲染文档与流程页签：项目文档、受控文档与 SOP 三个子页签。
 * @param props - 本地化函数、项目列表、当前项目与阶段草稿回调。
 * @returns 文档与流程页签内容。
 */
export function ProjectDocsPanel({ t, projects, project, onSelectProject, onTemplateDraft, view, onViewChange }: DocsProps) {
  const changeView = useCallback((value: string) => {
    if (value === 'documents' || value === 'controlled' || value === 'sop') onViewChange(value)
  }, [onViewChange])
  return <>
    <div className={css.subTabsRow}>
      <ManagementTabs label="文档与流程视图" value={view} variant="segmented"
        onChange={changeView} items={VIEWS} />
      {view !== 'controlled' && <ProjectPicker projects={projects} selectedCode={project?.code ?? ''} onChange={onSelectProject} />}
    </div>
    {view === 'documents' && <div className={css.stack}>
      <ProjectDocumentsPanel t={t} project={project} onTemplateDraft={onTemplateDraft} />
    </div>}
    {view === 'controlled' && <div className={css.stack}><ControlledDocumentsPanel t={t} /></div>}
    {view === 'sop' && <div className={css.scroll}><ProjectSopPanel t={t} project={project} /></div>}
  </>
}
