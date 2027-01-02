import { registerChatPanel } from './modules/im/index.ts'
export type { AssistantService, AvatarVoice } from './app/assistant-service.ts'
import { createAssistantService } from './app/assistant-service.ts'
import { avatarWorkspace } from './app/avatar-workspace.ts'
import { createMyWorkContributionService } from './my-work-contributions.ts'

/** 桌宠窗口与待办提醒的共享 API：供形象插件等外部包复用（桌面宿主桥接与真实待办筛选）。 */
export { currentWindowMode, movePetWindow, switchWindowMode, expandPetWindow } from './app/desktop-window-mode.ts'
export { createAvatarEnabledStore } from './app/avatar-enabled.ts'
export type { WindowMode } from './app/desktop-window-mode.ts'
export { fetchTodos } from './modules/todos/todos-source.ts'
export { fetchTodoSnapshot } from './modules/todos/todos-source.ts'
export { deleteTodo, patchTodo } from './modules/todos/todos-source.ts'
export type { Preferences as ReminderPreferences } from './app/reminder-channel.ts'
export type { TodoItem, TodoPatch } from './modules/todos/todos-model.ts'
export { openTodoCount, petReminder } from './app/desktop-pet-reminders.ts'
export type { PetReminder } from './app/desktop-pet-reminders.ts'
/** 元枢基础服务客户端；提供身份、设置和会话能力，不注册岗位页面或菜单。 */
export { BusinessA2uiChart, businessChartCatalog } from './charts/catalog.tsx'
export { chartSpecSchema, parseChartSpec } from './charts/model.ts'
export type { ChartSpec } from './charts/model.ts'
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-api-remotes/client'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type {} from '@deepseek-ai/dsh-client-ui-sidebar/client'
import type {} from '@deepseek-ai/dsh-client-ui-workspace/client'
import type {} from '@deepseek-ai/dsh-client-ui-conversation/client'
import type {} from '@deepseek-ai/dsh-client-ui-file-drag/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { SessionReference } from '@deepseek-ai/dsh-api-session-controller/client'
import type { WorkspaceId } from '@deepseek-ai/dsh-api-workspace-controller/client'
import { createElement } from 'react'
import { randomUUID } from '@deepseek-ai/dsh-util-crypto'
import { registerWorkbenchSettings } from './app/native-settings.tsx'
import { createSettingsSource } from './app/settings-source.ts'
import { AssistantWorkspaceDock } from './app/AssistantWorkspace.tsx'
import { registerSharedWorkspaceControl } from './app/SharedWorkspaceControl.tsx'
import { isHangyuTenant } from './app/startup-panel.ts'
export type {} from './app/SharedWorkspaceControl.tsx'
import { loadOemBrand, OemBrandMark, OemBrandName, PRODUCT_TITLE_EVENT } from './app/OemBrand.tsx'
import { en, zh } from './core/locales/locales.ts'
import { startTodoReminders } from './modules/todos/todos-reminder.ts'
import { assistantAccountKey, bindAssistantSession, BusinessFormError, ConversationBusinessForms, createCredentialGuard } from './modules/business-forms/index.ts'
import { initializeEnterpriseLogin } from './modules/business-forms/source.ts'
import { ACCESS_TOKEN_REFRESHED_EVENT, installTokenRefreshFetch } from './token-refresh.ts'
import { installClientLogForward } from './log-forward.ts'
import { syncTenantRuntime } from './tenant-runtime-sync.ts'
import { installAccountChangeWatch } from './account-change-watch.ts'
import { watchConversation } from './conversation-sync-source.ts'

declare module '@deepseek-ai/dsh-client-ui-slots/client' {
  interface LocaleNamespaceMap {
    /** Shaoshi role dashboards and shared demo workspace. */
    'yuanshu.workbench': keyof typeof en
  }

  interface SlotMap {
    /** Embedded native Conversation owned by the YuanShu assistant overlay. */
    'yuanshu.assistant.conversation': { kind: 'single'; scope: 'session' }
  }
}

/** 工作台会话使用的默认 Agent preset；元枢能力由技能和已授权的 MCP 工具提供。 */
const WORKBENCH_AGENT_PRESET = 'standard'
const ASSISTANT_SESSION_KEY = 'dsh.yuanshu.workbench.assistant-sessions.v2'
const ASSISTANT_SOURCE = 'yuanshuWorkbench'

declare module '@deepseek-ai/dsh-api-session-controller/client' {
  interface SessionReferenceSourceMap {
    yuanshuWorkbench: unknown
  }
}

function readAssistantSessions(): Record<string, string> {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(ASSISTANT_SESSION_KEY) ?? '{}')
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return {}
    return Object.fromEntries(Object.entries(value).filter((entry): entry is [string, string] => typeof entry[1] === 'string'))
  } catch (_invalidStorage) {
    return {}
  }
}

/** 共享身份、原生设置和会话服务的原生依赖。 */
export const inject = [
  'slots', 'locale', 'layout', 'uiWorkspace', 'sessions', 'workspaces',
  // Remote 命名空间必须先声明 inject，访问 ctx.remote.<namespace> 才不会抛错。
  'remote', 'remote.pluginManager', 'remote.agentPresets', 'remote.skills', 'remote.workspaceFiles', 'remote.session', 'remote.workspace',
]

/**
 * 注册企业基础服务，不再提供岗位工作台页面。
 * @param ctx - 提供原生设置、插槽与会话能力的客户端上下文。
 */
export function apply(ctx: Context): void {
  installClientLogForward(ctx)
  registerChatPanel(ctx)
  const hangyuTenant = isHangyuTenant()
  const settingsSource = createSettingsSource(ctx)
  if (!hangyuTenant) registerSharedWorkspaceControl(ctx)
  ctx.effect(() => {
    const lifetime = new AbortController()
    void initializeEnterpriseLogin(lifetime.signal)
    return () => { lifetime.abort() }
  }, 'yuanshu: initialize enterprise login')
  // 云端 JWT 60 分钟过期：装上 401 静默刷新后，元枢业务请求在令牌轮换后自动重放一次。
  ctx.effect(() => installTokenRefreshFetch(), 'yuanshu: token refresh fetch')
  // 登录后按当前租户挂载对应插件目录；未登录或切换账号时回到基础插件。
  ctx.effect(() => {
    syncTenantRuntime()
    if (typeof window === 'undefined') return () => {}
    const onCredentialsChanged = () => { syncTenantRuntime() }
    window.addEventListener('storage', onCredentialsChanged)
    window.addEventListener(ACCESS_TOKEN_REFRESHED_EVENT, onCredentialsChanged)
    return () => {
      window.removeEventListener('storage', onCredentialsChanged)
      window.removeEventListener(ACCESS_TOKEN_REFRESHED_EVENT, onCredentialsChanged)
    }
  }, 'yuanshu: tenant runtime sync')
  // 其他窗口或标签页切换账号、退出，或当前页面凭证被替换时整页重新加载，避免继续展示上一账号内容。
  ctx.effect(() => installAccountChangeWatch(), 'yuanshu: account change reload')
  ctx.effect(() => ctx.locale.register('yuanshu.workbench', { en, zh }), 'yuanshu: locale')
  const t = ctx.locale.bind('yuanshu.workbench')
  const settingsRuntime = registerWorkbenchSettings(ctx, settingsSource)
  const references = new Map<string, SessionReference>()
  const sessionsByRole = readAssistantSessions()
  const syncLifetime = new AbortController()
  const syncedSessions = new Set<SessionId>()
  ctx.effect(() => () => { syncLifetime.abort() }, 'yuanshu: conversation sync lifetime')
  const startConversationSync = (sessionId: SessionId): void => {
    if (syncedSessions.has(sessionId)) return
    syncedSessions.add(sessionId)
    watchConversation(ctx.remote.session, sessionId, () =>
      ctx.get('workspaces')?.list.getSnapshot().items.find(item => item.sessionIds.includes(sessionId))?.workspaceId,
    syncLifetime.signal)
  }
  // 用户在智能问答浮窗里切换选中的工作区；新建会话无来源工作区时归属这里。
  let selectedAssistantWorkspace: WorkspaceId | undefined
  // 数字人「对话」等入口新建会话时默认归属最近选中的工作区，缺省取列表第一个，避免浮窗停在“选择工作区”。
  const defaultAssistantWorkspace = (): WorkspaceId | undefined => {
    if (selectedAssistantWorkspace !== undefined) return selectedAssistantWorkspace
    return ctx.get('workspaces')?.list.getSnapshot().items[0]?.workspaceId
  }
  const voiceWorkspace = avatarWorkspace(ctx)
  const createAssistantSession = async (workspaceId = defaultAssistantWorkspace()): Promise<SessionId> => {
    return workspaceId === undefined
      ? ctx.sessions.create({ agentPreset: WORKBENCH_AGENT_PRESET })
      : ctx.sessions.create({ workspaceId, agentPreset: WORKBENCH_AGENT_PRESET })
  }
  const getAssistantSession = async (role: string, prompt?: string): Promise<SessionReference> => {
    const sameAccount = createCredentialGuard()
    const signal = AbortSignal.timeout(15_000)
    // 文字入口可新建空白离线会话，语音入口始终要求已验证的员工身份。
    const account = await assistantAccountKey(signal).catch((error: unknown) => {
      if (role !== 'avatar-voice') return undefined
      throw Object.assign(new Error('Employee verification failed'), { stage: 'identity',
        status: error instanceof BusinessFormError ? error.status : 0 })
    })
    if (!sameAccount()) throw new BusinessFormError(403)
    const target = role === 'avatar-voice' && account ? await voiceWorkspace.resolve(account, sameAccount) : undefined
    if (!sameAccount()) throw new BusinessFormError(403)
    const cacheKey = target?.cacheKey ?? `${account ?? randomUUID()}:${role}`
    const acquire = async (existing?: string): Promise<SessionReference> => {
      const id = existing === undefined ? await createAssistantSession(target?.id) : existing as SessionId
      if (!sameAccount()) throw new BusinessFormError(403)
      const ref = references.get(cacheKey) ?? ctx.sessions.retain(id, { source: ASSISTANT_SOURCE, facets: { conversation: true } })
      references.set(cacheKey, ref)
      let stage = 'create'
      try {
        await ref.ready
        if (!sameAccount()) throw new BusinessFormError(403)
        stage = 'bind'
        if (account !== undefined) await bindAssistantSession(ref.sessionId, signal, account)
        if (!sameAccount()) throw new BusinessFormError(403)
        sessionsByRole[cacheKey] = ref.sessionId
        localStorage.setItem(ASSISTANT_SESSION_KEY, JSON.stringify({ ...readAssistantSessions(), [cacheKey]: ref.sessionId }))
        startConversationSync(ref.sessionId)
        return ref
      } catch (error) {
        if (references.get(cacheKey) === ref) { references.delete(cacheKey); ref.release() }
        if (existing !== undefined && sameAccount() && (stage === 'create' || (error instanceof BusinessFormError && error.newSessionRequired))) {
          Reflect.deleteProperty(sessionsByRole, cacheKey)
          return acquire()
        }
        if (role !== 'avatar-voice') throw error
        throw Object.assign(new Error('Voice session unavailable'), { stage, status: error instanceof BusinessFormError ? error.status : 0 })
      }
    }
    let cached = account === undefined ? undefined : sessionsByRole[cacheKey] ?? readAssistantSessions()[cacheKey]
    if (target && cached) {
      const list = voiceWorkspace.snapshot()
      const row = list.items.find(item => item.workspaceId === target.id)
      if (!row?.sessionIds.some(id => id === cached) || list.archivedSessionIds.some(id => id === cached)) {
        references.get(cacheKey)?.release()
        references.delete(cacheKey)
        cached = undefined
      }
    }
    const reference = await acquire(cached)
    if (!sameAccount()) throw new BusinessFormError(403)
    if (prompt !== undefined && prompt !== '') {
      const scoped = ctx.sessions.scope(reference.sessionId)
      const conversation = scoped?.get('conversation')
      if (conversation === undefined) throw new Error('Workbench conversation unavailable')
      await conversation.send(prompt)
    }
    return reference
  }
  // 右栏按会话直接打开：同一会话复用已 retain 的引用，避免重复挂引用计数。
  const assistantSessionReferences = new Map<SessionId, SessionReference>()
  const openAssistantSession = async (sessionId: SessionId): Promise<SessionReference> => {
    const existing = assistantSessionReferences.get(sessionId)
    if (existing !== undefined) return existing
    const reference = ctx.sessions.retain(sessionId, { source: ASSISTANT_SOURCE, facets: { conversation: true } })
    assistantSessionReferences.set(sessionId, reference)
    await reference.ready
    startConversationSync(reference.sessionId)
    return reference
  }
  // 右栏在指定工作区下新建会话：已有历史会话也不复用，供工作区树的加号按钮使用。
  const createAssistantWorkspaceSession = async (workspaceId: WorkspaceId): Promise<SessionReference> => {
    selectedAssistantWorkspace = workspaceId
    const id = await ctx.sessions.create({ workspaceId, agentPreset: WORKBENCH_AGENT_PRESET })
    return await openAssistantSession(id)
  }
  const authorizedAssistant = async (operation: () => Promise<SessionReference>): Promise<SessionReference> => {
    const sameAccount = createCredentialGuard()
    const reference = await operation()
    if (!sameAccount()) throw new BusinessFormError(403)
    settingsRuntime.session.set(reference.sessionId)
    return reference
  }
  const assistantService = createAssistantService({
    identityGuard: createCredentialGuard, account: assistantAccountKey, workspace: voiceWorkspace,
    openSession: (role, prompt) => authorizedAssistant(() => getAssistantSession(role, prompt)),
    openExisting: sessionId => authorizedAssistant(async () => {
      await bindAssistantSession(sessionId, AbortSignal.timeout(15_000))
      return openAssistantSession(sessionId)
    }),
    createSession: workspace => authorizedAssistant(async () => {
      const reference = await createAssistantWorkspaceSession(workspace)
      await bindAssistantSession(reference.sessionId, AbortSignal.timeout(15_000))
      return reference
    }),
  })
  ctx.effect(() => {
    let sameAccount = createCredentialGuard()
    const changed = () => {
      if (sameAccount()) return
      assistantService.reset()
      settingsRuntime.session.set(undefined)
      for (const reference of references.values()) reference.release()
      for (const reference of assistantSessionReferences.values()) reference.release()
      references.clear(); assistantSessionReferences.clear()
      sameAccount = createCredentialGuard()
    }
    window.addEventListener('storage', changed)
    return () => { window.removeEventListener('storage', changed) }
  }, 'yuanshu: assistant identity lifecycle')
  ctx.provide('yuanshuAssistant', assistantService)
  ctx.provide('yuanshuMyWorkContributions', createMyWorkContributionService())
  if (!hangyuTenant) ctx.effect(() => startTodoReminders(t, () => assistantService.reminders.preferences.getSnapshot()?.enabled !== false), 'yuanshu: todo reminders')
  if (!hangyuTenant) ctx.effect(function* () {
    yield ctx.slots.inject('conversation.input.dock', () => ctx.slots.register({
      name: 'conversation.input.dock', id: 'yuanshu-assistant-workspace', order: 100,
    }, AssistantWorkspaceDock))
    yield ctx.slots.inject('conversation.input.overlay', () => ctx.slots.register({
      name: 'conversation.input.overlay', id: 'yuanshu-daily-report', locale: 'yuanshu.workbench',
    }, props => createElement(ConversationBusinessForms, {
      ...props, remote: ctx.remote.session, blocks: ctx.get('conversation')?.blocks, fileActions: ctx.get('fileActions'),
      onNewChat: async (signal: AbortSignal) => {
        const sameAccount = createCredentialGuard()
        const workspace = ctx.get('workspaces')?.list.getSnapshot().items.find(item => item.sessionIds.includes(props.sessionId))
        // 来源会话无工作区时，回落到用户在智能问答浮窗里切换选中的工作区。
        const workspaceId = workspace?.workspaceId ?? selectedAssistantWorkspace
        const id = await ctx.sessions.create({
          ...(workspaceId === undefined ? {} : { workspaceId }),
          agentPreset: WORKBENCH_AGENT_PRESET,
        })
        signal.throwIfAborted()
        if (!sameAccount()) throw new BusinessFormError(401)
        await bindAssistantSession(id, signal)
        signal.throwIfAborted()
        if (!sameAccount()) throw new BusinessFormError(401)
        ctx.uiWorkspace.openSession(id)
      },
    })))
  })
  // 品牌属于所有租户共用的外壳，不随业务入口筛选停用。
  ctx.effect(function* () {
    yield ctx.slots.inject('conversation.hero.brand.mark', () => ctx.slots.register({
      name: 'conversation.hero.brand.mark',
    }, OemBrandMark))
    yield ctx.slots.inject('sidebar.brand.mark', () => ctx.slots.register({
      name: 'sidebar.brand.mark',
    }, OemBrandMark))
    yield ctx.slots.inject('sidebar.brand.name', () => ctx.slots.register({
      name: 'sidebar.brand.name',
    }, () => createElement(OemBrandName, { t })))
    void loadOemBrand().then((brand) => {
      if (brand !== null) window.dispatchEvent(new CustomEvent(PRODUCT_TITLE_EVENT, { detail: t('brand.title', { name: brand.systemName }) }))
    })
  })
  ctx.effect(() => () => {
    for (const reference of references.values()) reference.release()
    references.clear()
    for (const reference of assistantSessionReferences.values()) reference.release()
    assistantSessionReferences.clear()
  }, 'yuanshu: assistant sessions')
}

export * from './plugin-support.ts'

export * from './public-center/index.ts'
