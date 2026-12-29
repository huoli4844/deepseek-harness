/** 选中项目的共有指标和详情；只展示已聚合的项目档案、成本与里程碑字段。 */
import { ProjectTemplateBrowser } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { StageTemplateDraft } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { useCallback, useEffect, useState } from 'react'
import type { ProjectDetailData } from './project-detail-model.ts'
import { loadProjectDetails } from './project-detail-source.ts'
import { projectDetailView, projectResourceErrorKey } from './project-detail-viewmodel.ts'
import { ProjectDetailScreens } from './ProjectDetailScreens.tsx'
import type { WorkbenchT } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { ProjectCardData } from './ProjectCardList.tsx'
import { projectDetailTabs, projectDetailTabLabel, type ProjectDetailTab } from './project-selection-viewmodel.ts'
import { ProjectManagementDetails } from './ProjectManagementDetails.tsx'
import css from './project-selection.module.css'

/** 当前项目的五页详情容器；切换项目时终止旧请求。 */
function LegacyProjectDetails({ t, card, tab, onTabChange }: {
  readonly t: WorkbenchT
  readonly card: ProjectCardData
  readonly tab: ProjectDetailTab
  readonly onTabChange: (tab: ProjectDetailTab) => void
  readonly onTemplateDraft?: StageTemplateDraft | undefined
  readonly onRefreshHome?: (() => void) | undefined
}) {
  const [detail, setDetail] = useState<{ readonly code: string; readonly data: ProjectDetailData }>()
  const [sortColumn, setSortColumn] = useState(0)
  const [descending, setDescending] = useState(false)
  const [columnWidths, setColumnWidths] = useState<Partial<Record<ProjectDetailTab, readonly number[]>>>({})
  const [drag, setDrag] = useState<{
    readonly tab: ProjectDetailTab
    readonly column: number
    readonly width: number
    readonly clientX: number
  }>()
  useEffect(() => {
    if (drag === undefined) return
    const move = (event: PointerEvent) => {
      const width = Math.max(90, drag.width + event.clientX - drag.clientX)
      setColumnWidths((previous) => {
        const widths = [...(previous[drag.tab] ?? Array.from({ length: drag.tab === 'procurement' ? 6 : drag.tab === 'relations' || drag.tab === 'documents' ? 4 : 5 }, () => 160))]
        widths[drag.column] = width
        return { ...previous, [drag.tab]: widths }
      })
    }
    const stop = () => { setDrag(undefined) }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', stop)
    return () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', stop) }
  }, [drag])
  useEffect(() => {
    const controller = new AbortController()
    setDetail(undefined)
    void loadProjectDetails(card.code, controller.signal, tab).then((data) => {
      if (!controller.signal.aborted) setDetail({ code: card.code, data })
    })
    return () => { controller.abort() }
  }, [card.code, tab])
  const current = detail?.code === card.code ? detail.data : undefined
  const view = current === undefined ? undefined : projectDetailView(card, current)
  const resource = tab === 'cost' ? 'budgets' : tab === 'procurement' ? 'purchase-orders'
    : tab === 'progress' ? 'milestones' : tab === 'relations' ? 'stakeholders' : 'documents'
  const failures = current === undefined ? [] : tab === 'progress'
    ? [current.milestones, current.gates].filter(item => item.failed)
    : tab === 'documents' ? [current.documents, current.reports].filter(item => item.failed)
      : [current[resource]].filter(item => item.failed)
  const fullyUnavailable = tab === 'progress' || tab === 'documents' ? failures.length === 2 : failures.length === 1
  const errorKey = failures.some(item => item.status === 401 || item.status === 403)
    ? 'prj.detail.denied' : failures[0] === undefined ? undefined : projectResourceErrorKey(failures[0])
  const resizeColumn = useCallback((column: number, width: number, clientX: number) => {
    setDrag({ tab, column, width, clientX })
  }, [tab])
  const sortColumnBy = useCallback((column: number) => {
    setDescending(column === sortColumn ? !descending : false); setSortColumn(column)
  }, [sortColumn, descending])
  return <section className={css.detail} aria-label={t('prj.selection.details')}>
    <div className={css.heading}><strong>{card.name}</strong><span>{t('prj.detail.projectCode', { code: card.code })}</span></div>
    <div className={css.tabs} role="tablist" aria-label={t('prj.selection.details')}>
      {projectDetailTabs.map(key => <button key={key} id={`project-detail-tab-${key}`}
        type="button" role="tab" aria-controls="project-detail-panel"
        aria-selected={tab === key} onClick={() => { onTabChange(key); setSortColumn(0); setDescending(false) }}>
        {projectDetailTabLabel(key, t)}
      </button>)}
    </div>
    <div role="tabpanel" id="project-detail-panel" aria-labelledby={`project-detail-tab-${tab}`}>
      {view === undefined ? <p role="status">{t('prj.detail.loading')}</p>
        : fullyUnavailable && tab !== 'cost' ? <p role="alert">{t(errorKey ?? 'prj.detail.unavailable')}</p>
          : <>{errorKey !== undefined && <p role="alert">{t(errorKey)}</p>}
            <ProjectDetailScreens t={t} tab={tab === 'overview' || tab === 'milestones' || tab === 'tasks'
              || tab === 'governance' || tab === 'delivery' ? 'cost' : tab} view={view} sortColumn={sortColumn} descending={descending}
            widths={columnWidths[tab] ?? Array.from({ length: tab === 'procurement' ? 6 : tab === 'relations' || tab === 'documents' ? 4 : 5 }, () => 160)}
            onResizeStart={resizeColumn}
            onSort={sortColumnBy} /></>}
    </div>
  </section>
}

/** 共用详情导航，管理专题与原有业务列表分别按需加载。 */
export function ProjectSelectionDetails(props: Parameters<typeof LegacyProjectDetails>[0]) {
  const { tab, card, t, onTabChange } = props
  if (tab !== 'overview' && tab !== 'milestones' && tab !== 'tasks' && tab !== 'governance'
    && tab !== 'delivery' && tab !== 'documents') return <LegacyProjectDetails {...props} />
  return <section className={`${css.detail}${tab === 'documents' ? ` ${css.templateDetail}` : ''}`} aria-label="项目管理详情">
    <div className={css.heading}><strong>{card.name}</strong><span>{card.code}</span></div>
    <div className={css.tabs} role="tablist" aria-label="项目管理详情">
      {projectDetailTabs.map(key => <button key={key} type="button" role="tab" aria-selected={tab === key}
        aria-controls="project-management-panel" onClick={() => { onTabChange(key) }}>{projectDetailTabLabel(key, t)}</button>)}
    </div>
    <div id="project-management-panel" role="tabpanel" className={tab === 'documents' ? css.templatePanel : undefined}
      aria-label={projectDetailTabLabel(tab, t)}>
      {tab === 'documents' ? <ProjectTemplateBrowser key={card.code}
        project={{ code: card.code, name: card.name, stage: projectDetailViewStage(card, t) }} onStageDraft={props.onTemplateDraft} />
        : <ProjectManagementDetails key={`${card.code}-${tab}`} card={card} tab={tab} t={t} onTabChange={onTabChange}
          onRefreshHome={props.onRefreshHome} />}
    </div>
  </section>
}

/** 阶段取项目已有枚举翻译，未知阶段保留正式原值。 */
function projectDetailViewStage(card: ProjectCardData, t: WorkbenchT): string {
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
