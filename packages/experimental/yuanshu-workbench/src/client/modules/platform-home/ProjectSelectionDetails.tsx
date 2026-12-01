/** 选中项目的共有指标和详情；只展示已聚合的项目档案、成本与里程碑字段。 */
import { useEffect, useState } from 'react'
import type { ProjectDetailData } from './project-detail-model.ts'
import { loadProjectDetails } from './project-detail-source.ts'
import { projectDetailView, projectResourceErrorKey } from './project-detail-viewmodel.ts'
import { ProjectDetailScreens } from './ProjectDetailScreens.tsx'
import type { WorkbenchT } from '../../app/page-api.ts'
import type { ProjectCardData } from './ProjectCardList.tsx'
import { projectAmount, projectDetailTabs, type ProjectDetailTab } from './project-selection-viewmodel.ts'
import css from './project-selection.module.css'

/** 选中项目的四格共有指标。 */
export function ProjectSelectionMetrics({ t, card }: { readonly t: WorkbenchT; readonly card: ProjectCardData }) {
  const values = [
    { key: 'prj.card.contract', value: card.contractAmount, text: projectAmount(card.contractAmount) },
    { key: 'prj.card.budget', value: card.budgetTotal ?? card.budgetAmount,
      text: projectAmount(card.budgetTotal ?? card.budgetAmount) },
    { key: 'prj.card.costExecution', value: card.actualTotal, text: projectAmount(card.actualTotal) },
    { key: 'prj.card.progress', value: card.progressPercent,
      text: card.progressPercent === undefined ? '— — —' : `${card.progressPercent}%` },
  ] as const
  return <section className={css.metrics} aria-label={t('prj.selection.metrics')}>
    {values.map(item => <div className={css.metric} key={item.key}>
      <small>{t(item.key)}</small><strong>{item.text}</strong>
      {item.value === undefined && <small>{t('prj.detail.ready')} · {t('prj.detail.source')}</small>}
    </div>)}
  </section>
}

/** 当前项目的五页详情容器；切换项目时终止旧请求。 */
export function ProjectSelectionDetails({ t, card, tab, onTabChange }: {
  readonly t: WorkbenchT
  readonly card: ProjectCardData
  readonly tab: ProjectDetailTab
  readonly onTabChange: (tab: ProjectDetailTab) => void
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
    void loadProjectDetails(card.code, controller.signal).then((data) => {
      if (!controller.signal.aborted) setDetail({ code: card.code, data })
    })
    return () => { controller.abort() }
  }, [card.code])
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
  return <section className={css.detail} aria-label={t('prj.selection.details')}>
    <div className={css.heading}><strong>{card.name}</strong><span>{t('prj.detail.projectCode', { code: card.code })}</span></div>
    <div className={css.tabs} role="tablist" aria-label={t('prj.selection.details')}>
      {projectDetailTabs.map(key => <button key={key} id={`project-detail-tab-${key}`}
        type="button" role="tab" aria-controls="project-detail-panel"
        aria-selected={tab === key} onClick={() => { onTabChange(key); setSortColumn(0); setDescending(false) }}>
        {t(`prj.detail.${key}`)}
      </button>)}
    </div>
    <div role="tabpanel" id="project-detail-panel" aria-labelledby={`project-detail-tab-${tab}`}>
      {view === undefined ? <p role="status">{t('prj.detail.loading')}</p>
        : fullyUnavailable && tab !== 'cost' ? <p role="alert">{t(errorKey ?? 'prj.detail.unavailable')}</p>
          : <>{errorKey !== undefined && <p role="alert">{t(errorKey)}</p>}
            <ProjectDetailScreens t={t} tab={tab} view={view} sortColumn={sortColumn} descending={descending}
              widths={columnWidths[tab] ?? Array.from({ length: tab === 'procurement' ? 6 : tab === 'relations' || tab === 'documents' ? 4 : 5 }, () => 160)}
              onResizeStart={(column, width, clientX) => { setDrag({ tab, column, width, clientX }) }}
              onSort={(column) => { setDescending(column === sortColumn ? !descending : false); setSortColumn(column) }} /></>}
    </div>
  </section>
}
