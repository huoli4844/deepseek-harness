/** 会话面板测试数据；只用于离线验证，不进入产品页面。 */
import { brandString } from '@deepseek-ai/dsh-brand'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { SessionSnapshot, SessionListState } from '@deepseek-ai/dsh-api-session-controller/client'

export const sessionId = brandString<SessionId>('session-panel-test')
export const childId = brandString<SessionId>('session-panel-child')
export const session: SessionSnapshot = {
  sessionId, pendingSubmissions: [], running: false, subagent: null, removed: false,
  openState: 'open', openError: null, hasMore: false, historyWasPartial: false,
  loadingOlder: false, historyLoadStatus: 'idle', promptError: null, blank: false,
  lastAgentError: null, promptAttempted: true, awaitingFirstTurn: false,
}
export const catalog: SessionListState = {
  ids: [sessionId], phase: 'ready', projectionsBySession: {},
  byId: { [sessionId]: { id: sessionId, displayTitle: '核对采购订单', running: false,
    retainedBy: {}, blank: false, updatedAt: 0, cwd: '/workspace/project' } },
}
