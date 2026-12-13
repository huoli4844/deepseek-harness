/** 工作区会话投影：按本地侧栏的可见性和分组口径生成行；不依赖 React 或网络请求。 */
import type { SessionListState, SessionSummary } from '@deepseek-ai/dsh-api-session-controller/client'
import type { WorkspaceSnapshot, WorkspaceView } from '@deepseek-ai/dsh-api-workspace-controller/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'

/** 工作区树的一组可见会话。 */
export interface WorkspaceTreeGroup {
  readonly workspace?: WorkspaceView
  readonly sessionIds: readonly SessionId[]
}

function currentRow(sessions: Pick<SessionListState, 'byId'>): SessionId | undefined {
  let row = Object.values(sessions.byId).find(item => (item.retainedBy.mainView ?? 0) > 0)
  const seen = new Set<SessionId>()
  while ((row?.origin === 'side' || row?.origin === 'subagent') && row.parentId && !seen.has(row.id)) {
    seen.add(row.id)
    row = sessions.byId[row.parentId]
  }
  return row?.id
}

function visible(row: SessionSummary | undefined, id: SessionId, current: SessionId | undefined,
  archived: ReadonlySet<SessionId>): boolean {
  return row !== undefined && row.origin !== 'side' && row.origin !== 'subagent'
    && (!row.blank || id === current) && !archived.has(id)
}

/** 与本地工作区默认视图一致：排除归档及未选中的空白会话，补上未分组。 */
export function workspaceTreeGroups(workspaces: WorkspaceSnapshot,
  sessions: Pick<SessionListState, 'ids' | 'byId'>): readonly WorkspaceTreeGroup[] {
  const archived = new Set(workspaces.archivedSessionIds)
  const current = currentRow(sessions)
  const accounted = new Set(workspaces.items.flatMap(workspace => workspace.sessionIds))
  const groups = workspaces.items.map(workspace => ({
    workspace,
    sessionIds: workspace.sessionIds.filter(id => visible(sessions.byId[id], id, current, archived)),
  }))
  const ungrouped = sessions.ids.filter(id => !accounted.has(id) && visible(sessions.byId[id], id, current, archived))
  return ungrouped.length > 0 ? [...groups, { sessionIds: ungrouped }] : groups
}
