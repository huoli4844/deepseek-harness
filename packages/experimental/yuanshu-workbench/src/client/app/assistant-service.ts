/** 智能问答协作契约：工作台提供授权会话，独立插件拥有浮窗，不依赖页面组件。 */
import type { SessionReference } from '@deepseek-ai/dsh-api-session-controller/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { WorkspaceId } from '@deepseek-ai/dsh-api-workspace-controller/client'
import { createSnapshotStore } from '@deepseek-ai/dsh-client-store'

/** 业务页面请求智能问答，不直接操作插件窗口。 */
export interface AssistantRequest { readonly prompt?: string; readonly role: string; readonly revision: number }
/** 授权会话与浮窗请求通道，状态属于当前插件实例。 */
export interface AssistantService {
  readonly openSession: (role: string, prompt?: string) => Promise<SessionReference>
  readonly openExisting: (id: SessionId) => Promise<SessionReference>
  readonly createSession: (workspace: WorkspaceId) => Promise<SessionReference>
  readonly consumeRequest: (revision: number) => boolean
  readonly reset: () => void
  readonly identity: { readonly getSnapshot: () => number; readonly subscribe: (listener: () => void) => () => void }
  readonly request: (prompt?: string, role?: string) => void
  readonly subscribe: (listener: () => void) => () => void
  readonly getSnapshot: () => AssistantRequest | undefined
  readonly active: {
    readonly getSnapshot: () => boolean
    readonly subscribe: (listener: () => void) => () => void
    readonly set: (value: boolean) => void
  }
}

declare module '@deepseek-ai/cordis' {
  interface Context { yuanshuAssistant: AssistantService }
}

/** 创建可释放的实例通道，会话生命周期仍由工作台宿主维护。 */
export function createAssistantService(actions: Pick<AssistantService, 'openSession' | 'openExisting' | 'createSession'>): AssistantService {
  const requests = createSnapshotStore<AssistantRequest | undefined>(undefined)
  const active = createSnapshotStore(false)
  const identity = createSnapshotStore(0)
  let revision = 0
  return { ...actions,
    consumeRequest: (id) => {
      if (requests.getSnapshot()?.revision !== id) return false
      requests.set(undefined); return true
    },
    reset: () => { requests.set(undefined); identity.set(identity.getSnapshot() + 1) },
    identity: { getSnapshot: () => identity.getSnapshot(), subscribe: listener => identity.subscribe(listener) },
    request: (prompt, role = 'project') => { requests.set({ ...(prompt ? { prompt } : {}), role, revision: ++revision }) },
    subscribe: listener => requests.subscribe(listener), getSnapshot: () => requests.getSnapshot(),
    active: { getSnapshot: () => active.getSnapshot(), subscribe: listener => active.subscribe(listener),
      set: (value) => { active.set(value) } },
  }
}
