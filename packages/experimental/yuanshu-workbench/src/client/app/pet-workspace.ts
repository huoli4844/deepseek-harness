/** 桌宠跨窗口恢复当前工作区；只保存标识，并以最新工作区列表核对，不读取会话内容。 */
import type { WorkspaceId, WorkspaceSnapshot } from '@deepseek-ai/dsh-api-workspace-controller/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'

const key = 'yuanshu-workbench-pet-workspace'

/** 记住当前问答会话所在的工作区。 */
export function rememberPetWorkspace(snapshot: WorkspaceSnapshot, sessionId: SessionId): void {
  const workspace = snapshot.items.find(item => item.sessionIds.includes(sessionId))
  if (!workspace) return
  try { localStorage.setItem(key, workspace.workspaceId) } catch { /* 无本地存储时保留当前会话。 */ }
}

/** 只返回当前列表仍存在的工作区。 */
export function petWorkspace(snapshot: WorkspaceSnapshot): WorkspaceId | undefined {
  let id: string | null = null
  try { id = localStorage.getItem(key) } catch { return undefined }
  return snapshot.items.find(item => item.workspaceId === id)?.workspaceId
}
