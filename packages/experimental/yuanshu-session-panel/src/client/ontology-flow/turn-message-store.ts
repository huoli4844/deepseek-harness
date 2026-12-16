/** 插件内当前轮次对话文本共享存储：由会话输入栏监听器发布，根级图谱入口订阅；不持久化。 */
import { createSnapshotStore, type ObservableSnapshot } from '@deepseek-ai/dsh-client-store'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { MentionMessage } from './mentions.ts'

/** 当前活跃会话的轮次文本快照。 */
export interface TurnMessageSnapshot {
  readonly sessionId: SessionId | undefined
  readonly messages: readonly MentionMessage[]
}

const EMPTY_TURN_MESSAGES: readonly MentionMessage[] = []

/** 保存最近一个活跃会话的当前轮次文本，并限制旧会话卸载时误清空新会话。 */
export class TurnMessageStore {
  private readonly store = createSnapshotStore<TurnMessageSnapshot>({
    sessionId: undefined, messages: EMPTY_TURN_MESSAGES,
  })

  /** 供插槽 Hook 订阅的只读快照源。 */
  readonly source: ObservableSnapshot<TurnMessageSnapshot> = this.store

  /**
   * 发布某会话当前轮次的最新文本。
   * @param sessionId - 发布会话。
   * @param messages - 当前轮次消息。
   */
  publish(sessionId: SessionId, messages: readonly MentionMessage[]): void {
    this.store.set({ sessionId, messages })
  }

  /**
   * 发布会话卸载时清空它自己的轮次文本，不影响已经切换后的新会话。
   * @param sessionId - 正在卸载的会话。
   */
  clear(sessionId: SessionId): void {
    if (this.store.getSnapshot().sessionId === sessionId) {
      this.store.set({ sessionId: undefined, messages: EMPTY_TURN_MESSAGES })
    }
  }
}
