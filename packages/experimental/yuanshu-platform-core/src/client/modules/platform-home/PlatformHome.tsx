/** 已登录员工的工作台首页分区：展示宿主返回的风险、任务与项目卡，并驱动项目详情。 */
import type { ProjectNavigation } from '../../navigation/use-navigation.ts'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { ProjectSop } from '../project-sop/ProjectSop.tsx'
import { ProjectCardList } from './ProjectCardList.tsx'
import type { ProjectCardData } from './ProjectCardList.tsx'
import { ProjectSelectionDetails } from './ProjectSelectionDetails.tsx'
import { ProjectHomeStatus } from './ProjectHomeStatus.tsx'
import type { ProjectHomeItem } from './project-home-model.ts'
import { useProjectHome } from './use-project-home.ts'
import type { StageTemplateDraft } from '@deepseek-ai/dsh-yuanshu-doclib/client'
import { projectDetailTabs, selectedProject, type ProjectDetailTab } from './project-selection-viewmodel.ts'
import css from '../../app/Workbench.module.css'
import cardCss from './project-cards.module.css'

/**
 * 在当前面板打开期间渲染宿主提供的员工投影。
 * @param props - 本地化文案、选中分区、分析回调与项目导航。
 * @returns 实时工作列表、结构化项目卡与请求状态。
 */
export function PlatformHome({ t, onAnalyze, section, onTemplateDraft, navigation }: PropsLocale<'yuanshu.workbench'> & {
  readonly section: string
  readonly onAnalyze: (prompt: string, sessionKey: string) => void
  readonly onTemplateDraft?: StageTemplateDraft | undefined
  readonly navigation?: ProjectNavigation | undefined
}) {
  const [selected, setSelected] = useState<ProjectHomeItem>()
  const [selectedProjectCode, setSelectedProjectCode] = useState<string>()
  const [navigationProject, setNavigationProject] = useState<ProjectCardData>()
  const appliedNavigation = useRef<string>(undefined)
  const completedNavigation = useRef<string>(undefined)
  const [projectTab, setProjectTab] = useState<ProjectDetailTab>('overview')
  const { state, retry, openConsent } = useProjectHome(section)
  const project = state.kind === 'ready' && section === 'project-operations'
    ? selectedProject([...(navigationProject ? [navigationProject] : []), ...(state.home.projects ?? [])], selectedProjectCode)
    : undefined
  useEffect(() => {
    if (!navigation || appliedNavigation.current === navigation.id || state.kind !== 'ready' || section !== 'project-operations') return
    appliedNavigation.current = navigation.id
    if (navigation.project) { setNavigationProject(navigation.project); setSelectedProjectCode(navigation.project.code) }
    const tab = projectDetailTabs.find(item => item === navigation.tab)
    if (tab) setProjectTab(tab)
  }, [navigation, state.kind, section])
  useEffect(() => {
    if (!navigation || section !== 'project-operations' || state.kind !== 'ready') return
    if (navigation.project && project?.code !== navigation.project.code) return
    if (navigation.tab && projectTab !== navigation.tab) return
    if (appliedNavigation.current === navigation.id && completedNavigation.current !== navigation.id) {
      completedNavigation.current = navigation.id
      navigation.complete()
    }
  }, [navigation, project?.code, projectTab, section, state.kind])
  const itemActions = useMemo(() => new Map(state.kind === 'ready'
    ? state.home.items.map(item => [`${item.kind}:${item.id}`, () => { setSelected(item) }]) : []), [state])
  const analyzeSelected = useCallback(() => {
    if (!selected || state.kind !== 'ready') return
    const { employee } = state.home
    onAnalyze(`${t('live.analysisPrompt')}\n${JSON.stringify(selected)}`,
      `item:${employee.tenantId}:${employee.userId}:${selected.kind}:${selected.id}`)
  }, [selected, state, onAnalyze, t])
  const templateMode = section === 'project-operations' && projectTab === 'documents'
  return <div className={templateMode ? cardCss.templateLayout : cardCss.standardLayout}>
    {section === 'project-operations' && <ProjectSop t={t} project={project} />}
    <section className={section === 'project-operations' ? `${css.card} ${cardCss.projectPage}${templateMode ? ` ${cardCss.templateProjectPage}` : ''}` : css.card}>
      {state.kind !== 'ready' && <ProjectHomeStatus t={t} state={state} onRetry={retry} onOpenConsent={openConsent} />}
      {state.kind === 'ready' && <>
        {/* 工作台名称（如「采购工作台」）来自岗位投影，与项目管理页内容不符，该分区不显示。 */}
        {section !== 'project-operations' && state.home.name !== '' && <p>{state.home.name}</p>}
        {/* 项目管理分区：有结构化项目卡时不再显示空态判定里的 rows 依赖。 */}
        {state.home.items.length === 0 && state.home.rows.length === 0
          && !(section === 'project-operations' && (state.home.projects?.length ?? 0) > 0)
          ? <p>{t('live.emptySection')}</p>
          : state.home.items.length > 0 && <ul>
            {state.home.items.map(item => <li key={`${item.kind}:${item.id}`}>
              <Button onClick={itemActions.get(`${item.kind}:${item.id}`)}>{t(item.kind === 'risk' ? 'live.risk' : 'live.task')} · {item.title}</Button>
            </li>)}
          </ul>}
        {/* 项目管理分区优先渲染结构化项目卡（预算/成本/工时/节点）；聚合失败回退名称状态卡，其余分区保持纵向列表。 */}
        {navigationProject !== undefined || (state.home.projects !== undefined && state.home.projects.length > 0)
          ? <ProjectCardList t={t} cards={navigationProject
            ? [navigationProject, ...(state.home.projects ?? []).filter(card => card.code !== navigationProject.code)]
            : state.home.projects ?? []} selectedCode={project?.code ?? ''}
          onSelect={setSelectedProjectCode} />
          : section === 'project-operations' && state.home.rows.length > 0
            ? <ul className={cardCss.homeProjectCards} aria-label={t('project.operations.portfolio')}>
              {state.home.rows.map((row, index) => <li className={`${cardCss.homeProjectCard} ${cardCss.fallback}`} key={index}>
                <strong>{row.title}</strong>
                {row.detail && <small>{row.detail}</small>}
              </li>)}
            </ul>
            : state.home.rows.length > 0 && <ul>
              {state.home.rows.map((row, index) => <li key={index}>
                <strong>{row.title}</strong>{row.detail && <p>{row.detail}</p>}
              </li>)}
            </ul>}
        {project !== undefined && <ProjectSelectionDetails t={t} card={project} tab={projectTab}
          onTabChange={setProjectTab} onTemplateDraft={onTemplateDraft} />}
        {selected && <section>
          <h2>{selected.title}</h2>
          <dl>
            {(['code', 'project', 'owner', 'deadline', 'status'] as const).map(field => selected[field] &&
              <div key={field}><dt>{t(`live.${field}`)}</dt><dd>{selected[field]}</dd></div>)}
          </dl>
          <Button onClick={analyzeSelected}>{t('live.analyze')}</Button>
        </section>}
      </>}
    </section>
  </div>
}
