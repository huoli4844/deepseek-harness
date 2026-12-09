import type { ProjectNavigation } from '../../navigation/use-navigation.ts'
/** The authenticated employee's live risk and task projection. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { ProjectSop } from '../project-sop/ProjectSop.tsx'
import { ProjectCardList } from './ProjectCardList.tsx'
import type { ProjectCardData } from './ProjectCardList.tsx'
import { ProjectSelectionDetails } from './ProjectSelectionDetails.tsx'
import type { StageTemplateDraft } from '@deepseek-ai/dsh-yuanshu-doclib/client'
import { projectDetailTabs, selectedProject, type ProjectDetailTab } from './project-selection-viewmodel.ts'
import css from '../../app/Workbench.module.css'
import cardCss from './project-cards.module.css'

type Item = {
  readonly kind: 'risk' | 'task'
  readonly id: number
  readonly title: string
  readonly code?: string
  readonly project?: string
  readonly owner?: string
  readonly deadline?: string
  readonly status?: string
}
type Home = {
  readonly name: string
  readonly employee: { tenantId: string; userId: number }
  readonly rows: readonly { title: string; detail: string }[]
  readonly items: readonly Item[]
  /** 项目管理分区的结构化项目卡；宿主 REST 聚合失败时缺省，回退 rows。 */
  readonly projects?: readonly ProjectCardData[]
}
type State =
  | { kind: 'loading' }
  | { kind: 'login' }
  | { kind: 'connecting' }
  | { kind: 'denied' }
  | { kind: 'failure'; status?: number; upstream?: number; detail?: string }
  | { kind: 'consent'; url: string }
  | { kind: 'ready'; home: Home }

/** Keys a failure state can map its status codes onto. */
type FailureKey =
  | 'live.login' | 'live.denied' | 'live.busy' | 'live.connecting'
  | 'live.ratelimited' | 'live.serverError' | 'live.network' | 'live.failure'

/**
 * Explain a failed load by its status codes: the local route status first,
 * with YuanShu's own backend status (e.g. 429 rate limiting) taking priority
 * when it is the actual cause.
 */
function messageKeyFor(state: { status?: number; upstream?: number }): FailureKey {
  if (state.status === undefined) return 'live.network'
  if (state.status === 429 || state.upstream === 429) return 'live.ratelimited'
  if (state.status === 401) return 'live.login'
  if (state.status === 403) return 'live.denied'
  if (state.status === 409) return 'live.busy'
  if (state.status === 424) return 'live.connecting'
  if (state.status >= 500) return 'live.serverError'
  return 'live.failure'
}

/**
 * Render the Host-owned employee projection while this panel is open.
 * @param props - Localized workbench labels.
 * @returns The live work queue and its request status.
 */
export function PlatformHome({ t, onAnalyze, section, onTemplateDraft, navigation }: PropsLocale<'yuanshu.workbench'> & {
  readonly section: string
  readonly onAnalyze: (prompt: string, sessionKey: string) => void
  readonly onTemplateDraft?: StageTemplateDraft | undefined
  readonly navigation?: ProjectNavigation | undefined
}) {
  const [selected, setSelected] = useState<Item>()
  const [selectedProjectCode, setSelectedProjectCode] = useState<string>()
  const [navigationProject, setNavigationProject] = useState<ProjectCardData>()
  const appliedNavigation = useRef<string>(undefined)
  const completedNavigation = useRef<string>(undefined)
  const [projectTab, setProjectTab] = useState<ProjectDetailTab>('overview')
  const [state, setState] = useState<State>({ kind: 'loading' })
  const [attempt, setAttempt] = useState(0)
  // While the explicit-consent window is open or the connection is still
  // being established, re-run the load cycle periodically: once the browser
  // consent lands the next GET returns ready.
  useEffect(() => {
    if (state.kind !== 'consent' && state.kind !== 'connecting') return
    const timer = setInterval(() => { setAttempt(value => value + 1) }, 3000)
    return () => { clearInterval(timer) }
  }, [state.kind])
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    const aborted = () => signal.aborted
    void (async () => {
      try {
        const token = localStorage.getItem('workbench-client-token')
        if (!token) {
          setState({ kind: 'login' })
          return
        }
        const headers = { authorization: `Bearer ${token}`, 'X-Active-Tenant': localStorage.getItem('yuanshu-active-tenant') ?? '' }
        const load = () => fetch(`/yuanshu-workbench/home?section=${encodeURIComponent(section)}`, { headers, signal })
        if (section === 'project-operations') {
          const basic = await fetch('/yuanshu-workbench/home?section=project-operations&basic=1', { headers, signal })
          if (basic.ok) {
            const home = await basic.json() as Home
            if (!aborted()) setState({ kind: 'ready', home })
            // 后台补充失败不撤掉已读取的真实档案，也不触发后台授权弹窗。
            try {
              const enriched = await load()
              if (enriched.ok) {
                const full = await enriched.json() as Home
                if (!aborted()) setState({ kind: 'ready', home: full })
              }
            } catch { /* 保留首屏档案，详情仍可独立读取。 */ }
            return
          }
        }
        let response = await load()
        if (response.status === 424 && !aborted()) {
          const grant = await fetch('/yuanshu-workbench/home', { method: 'POST', headers, signal })
          if (aborted()) return
          const grantBody = await grant.json().catch(() => undefined) as {
            authorizationUrl?: string
            upstream?: number
            detail?: string
          } | undefined
          if (grant.status === 401) {
            setState({ kind: 'login' })
            return
          }
          if (grant.status === 403) {
            const url = typeof grantBody?.authorizationUrl === 'string' && grantBody.authorizationUrl !== '' ? grantBody.authorizationUrl : undefined
            setState(url === undefined ? { kind: 'denied' } : { kind: 'consent', url })
            return
          }
          if (grant.status === 409) {
            // Another authorization attempt is already running: poll until it settles.
            setState({ kind: 'connecting' })
            return
          }
          if (!grant.ok) {
            setState({
              kind: 'failure',
              status: grant.status,
              ...(typeof grantBody?.upstream === 'number' ? { upstream: grantBody.upstream } : {}),
              ...(typeof grantBody?.detail === 'string' && grantBody.detail !== '' ? { detail: grantBody.detail } : {}),
            })
            return
          }
          response = await load()
        }
        if (aborted()) return
        if (response.status === 401) {
          setState({ kind: 'login' })
          return
        }
        if (response.status === 424) {
          setState({ kind: 'connecting' })
          return
        }
        if (!response.ok) {
          const body = await response.json().catch(() => undefined) as { upstream?: number; detail?: string } | undefined
          if (aborted()) return
          setState({
            kind: 'failure',
            status: response.status,
            ...(typeof body?.upstream === 'number' ? { upstream: body.upstream } : {}),
            ...(typeof body?.detail === 'string' && body.detail !== '' ? { detail: body.detail } : {}),
          })
          return
        }
        const home = await response.json() as Home
        if (!aborted()) setState({ kind: 'ready', home })
      } catch (_loadFailed) {
        if (!aborted()) setState({ kind: 'failure' })
      }
    })()
    return () => { controller.abort() }
  }, [attempt, section])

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
  const retry = useCallback(() => { setState({ kind: 'loading' }); setAttempt(value => value + 1) }, [])
  const openConsent = useCallback(() => { if (state.kind === 'consent') window.open(state.url, '_blank', 'noopener') }, [state])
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
      {state.kind === 'loading' && <p role="status">{t('live.loading')}</p>}
      {state.kind === 'login' && <p role="alert">{t('live.login')}</p>}
      {state.kind === 'connecting' && <>
        <p role="status">{t('live.connecting')}</p>
        <Button onClick={retry}>{t('live.retry')}</Button>
      </>}
      {state.kind === 'consent' && <>
        <p role="alert">{t('live.consent')}</p>
        <Button onClick={openConsent}>{t('live.consentOpen')}</Button>
        <Button onClick={retry}>{t('live.retry')}</Button>
      </>}
      {(state.kind === 'failure' || state.kind === 'denied') && <>
        <p role="alert">{t(state.kind === 'denied' ? 'live.denied' : messageKeyFor(state))}</p>
        {state.kind === 'failure' && (state.status !== undefined || state.upstream !== undefined || state.detail !== undefined) && <p className={css.statusMeta}>
          {[
            state.status !== undefined ? `${t('live.errorCode')} ${state.status}` : undefined,
            state.upstream !== undefined ? `${t('live.upstreamCode')} ${state.upstream}` : undefined,
            state.detail !== undefined ? state.detail.slice(0, 160) : undefined,
          ].filter(Boolean).join(' · ')}
        </p>}
        <Button onClick={retry}>{t('live.retry')}</Button>
      </>}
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
