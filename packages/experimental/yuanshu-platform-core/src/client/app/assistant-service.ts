/** 智能问答协作契约：工作台提供授权会话，独立插件拥有浮窗，不依赖页面组件。 */
import type { SessionReference } from '@deepseek-ai/dsh-api-session-controller/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { WorkspaceId } from '@deepseek-ai/dsh-api-workspace-controller/client'
import { createSnapshotStore } from '@deepseek-ai/dsh-client-store'
import { createWakePhraseStore } from './wake-phrase.ts'
import { createReminderChannel } from './reminder-channel.ts'
import type { avatarWorkspace } from './avatar-workspace.ts'
import type { WorkbenchTranslate } from '../shared/workbench-text.ts'

/** 业务页面请求智能问答，不直接操作插件窗口。 */
export interface AssistantRequest { readonly prompt?: string; readonly role: string; readonly revision: number }
/** 形象可以读取当前播报短句和音量，不传递录音或历史消息。 */
export interface AvatarVoice {
  /** 同步当前形象，供对话和主动提醒选择音色。 */
  readonly setAvatar?: (id: string) => void
  readonly announce?: (text: string) => void
  readonly cancelAnnouncement?: () => void
  /** 形象显示时按本机偏好进入待机，隐藏时释放采集。 */
  readonly resumeWake?: () => void
  readonly toggleWake?: () => void
  readonly wakeEnabled?: () => boolean
  readonly caption?: () => string
  readonly onVolume?: (listener: (rms: number) => void) => () => void
  readonly toggle: () => void
  readonly stop: () => void
  readonly subscribe: (notify: () => void) => () => void
  readonly getSnapshot: () => string
}
/** 授权会话与浮窗请求通道，状态属于当前插件实例。 */
export interface AssistantService {
  readonly workspace?: ReturnType<typeof avatarWorkspace>
  readonly reminders: ReturnType<typeof createReminderChannel>
  readonly account?: (signal: AbortSignal) => Promise<string>
  readonly wakePhrase: ReturnType<typeof createWakePhraseStore>
  readonly identityGuard: () => () => boolean
  readonly voice: {
    readonly getSnapshot: () => AvatarVoice | undefined
    readonly subscribe: (notify: () => void) => () => void
    readonly set: (voice: AvatarVoice | undefined) => void
  }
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

/** 创建可释放的实例通道，会话生命周期仍由工作台宿主维护。
 * @param actions - 工作台提供的会话与身份能力。
 * @param translate - 当前语言的翻译函数；缺省回退中文。
 */
export function createAssistantService(actions: Pick<AssistantService,
  'openSession' | 'openExisting' | 'createSession' | 'identityGuard' | 'account' | 'workspace'>, translate?: WorkbenchTranslate): AssistantService {
  const requests = createSnapshotStore<AssistantRequest | undefined>(undefined)
  const active = createSnapshotStore(false)
  const identity = createSnapshotStore(0)
  let revision = 0
  const voice = createSnapshotStore<AvatarVoice | undefined>(undefined)
  return { ...actions, voice, wakePhrase: createWakePhraseStore(translate), reminders: createReminderChannel(),
    consumeRequest: (id) => {
      if (requests.getSnapshot()?.revision !== id) return false
      requests.set(undefined); return true
    },
    reset: () => { voice.getSnapshot()?.stop(); requests.set(undefined); identity.set(identity.getSnapshot() + 1) },
    identity: { getSnapshot: () => identity.getSnapshot(), subscribe: listener => identity.subscribe(listener) },
    request: (prompt, role = 'project') => { requests.set({ ...(prompt ? { prompt } : {}), role, revision: ++revision }) },
    subscribe: listener => requests.subscribe(listener), getSnapshot: () => requests.getSnapshot(),
    active: { getSnapshot: () => active.getSnapshot(), subscribe: listener => active.subscribe(listener),
      set: (value) => { active.set(value) } },
  }
}
