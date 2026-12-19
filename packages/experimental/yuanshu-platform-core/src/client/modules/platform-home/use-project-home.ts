/** 工作台首页投影加载：统一登录、授权同意、连接轮询与项目分区两段读取，供平台首页与项目工作台复用。 */
import { useCallback, useEffect, useState } from 'react'
import type { ProjectHome, ProjectHomeFailureKey, ProjectHomeState } from './project-home-model.ts'

/**
 * 将失败状态码映射为界面提示键：本地路由状态优先，后台限流 429 优先于其他状态。
 * @param state - 加载失败状态中的本地与后台上游状态码。
 * @returns 对应的本地化失败提示键。
 */
export function projectHomeFailureKey(state: {
  readonly status?: number | undefined
  readonly upstream?: number | undefined
}): ProjectHomeFailureKey {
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
 * 加载指定分区的工作台首页投影，并在授权同意或连接建立期间自动重试。
 * @param section - 工作台分区标识，项目管理面板使用 project-operations。
 * @returns 当前加载状态与重试、打开授权页动作。
 */

interface AssistantProjectionItem {
  readonly kind?: unknown
  readonly id?: unknown
  readonly title?: unknown
  readonly code?: unknown
  readonly project?: unknown
  readonly owner?: unknown
  readonly deadline?: unknown
  readonly status?: unknown
}

/** 从岗位工作台投影的 items 补齐项目个人工作台缺失的风险/任务字段。 */
function mergeAssistantPersonal(home: ProjectHome, data: unknown): ProjectHome {
  if (typeof data !== 'object' || data === null || !Object.hasOwn(data, 'items')) return home
  const rawItems = Reflect.get(data, 'items') as unknown
  if (!Array.isArray(rawItems)) return home
  const items = rawItems.filter((item): item is AssistantProjectionItem => typeof item === 'object' && item !== null)
  const risks = items.filter(item => item.kind === 'risk' && typeof item.id === 'number' && typeof item.title === 'string').map(item => ({
    id: item.id, title: item.title,
    ...(typeof item.code === 'string' ? { risk_code: item.code } : {}),
    ...(typeof item.project === 'string' ? { project_name: item.project } : {}),
    ...(typeof item.owner === 'string' ? { handler_name: item.owner } : {}),
    ...(typeof item.deadline === 'string' ? { deadline: item.deadline } : {}),
    ...(typeof item.status === 'string' ? { status: item.status } : {}),
  }))
  const tasks = items.filter(item => item.kind === 'task' && typeof item.id === 'number' && typeof item.title === 'string').map(item => ({
    id: item.id, name: item.title,
    ...(typeof item.code === 'string' ? { code: item.code } : {}),
    ...(typeof item.project === 'string' ? { project_name: item.project } : {}),
    ...(typeof item.owner === 'string' ? { owner_name: item.owner } : {}),
    ...(typeof item.deadline === 'string' ? { plan_end: item.deadline } : {}),
    ...(typeof item.status === 'string' ? { status: item.status } : {}),
  }))
  return {
    ...home,
    ...(home.risks === undefined && risks.length > 0 ? { risks } : {}),
    ...(home.my_tasks === undefined && tasks.length > 0 ? { my_tasks: tasks } : {}),
  }
}

export function useProjectHome(section: string): {
  readonly state: ProjectHomeState
  readonly retry: () => void
  readonly openConsent: () => void
} {
  const [state, setState] = useState<ProjectHomeState>({ kind: 'loading' })
  const [attempt, setAttempt] = useState(0)
  // 授权同意窗口打开或连接仍在建立时周期性重试：浏览器完成同意后下一次 GET 返回就绪。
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
            const basicHome = await basic.json() as ProjectHome
            if (!aborted()) setState({ kind: 'ready', home: basicHome })
            // 后台补充失败不撤掉已读取的真实档案，也不触发后台授权弹窗。
            let merged = basicHome
            try {
              const enriched = await load()
              if (enriched.ok) merged = await enriched.json() as ProjectHome
            } catch (error) {
              // 保留首屏档案，详情仍可独立读取。
              void error
            }
            if (merged.risks === undefined && merged.my_tasks === undefined) {
              try {
                const assistant = await fetch('/yuanshu-workbench/home?section=assistant', { headers, signal })
                if (assistant.ok) merged = mergeAssistantPersonal(merged, await assistant.json() as unknown)
              } catch (error) {
                // 岗位个人投影不可用时保留项目档案，不推断个人事项。
                void error
              }
            }
            if (!aborted()) setState({ kind: 'ready', home: merged })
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
            // 另一次授权流程正在运行：轮询等待结束。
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
        const home = await response.json() as ProjectHome
        if (!aborted()) setState({ kind: 'ready', home })
      } catch (_loadFailed) {
        if (!aborted()) setState({ kind: 'failure' })
      }
    })()
    return () => { controller.abort() }
  }, [attempt, section])
  const retry = useCallback(() => { setState({ kind: 'loading' }); setAttempt(value => value + 1) }, [])
  const openConsent = useCallback(() => { if (state.kind === 'consent') window.open(state.url, '_blank', 'noopener') }, [state])
  return { state, retry, openConsent }
}
