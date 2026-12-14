/** 航宇问答的输入类型与窗口几何；不依赖宿主服务、React 或文件访问。 */
import type { SessionReference } from '@deepseek-ai/dsh-api-session-controller/client'
import type { WorkspaceId } from '@deepseek-ai/dsh-api-workspace-controller/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'

/** 问答容器只通过已注册的工作区操作取得真实会话。 */
export interface AssistantActions {
  readonly openWorkspace: (id: WorkspaceId, fresh: boolean) => Promise<SessionReference>
  readonly openSession: (id: SessionId) => Promise<SessionReference>
}

/** 浮窗左上角位置。 */
export interface AssistantPosition { readonly x: number; readonly y: number }

/** 用户设定的浮窗矩形，在移动或收起时保留尺寸。 */
export interface AssistantBounds extends AssistantPosition { readonly width: number; readonly height: number }

/** 边缘及四角缩放方向。 */
export type AssistantResizeEdge = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw'

/** 将浮窗限制在当前视口内，窄窗口同时缩小浮窗。 */
export function clampAssistant(position: AssistantPosition & Partial<Pick<AssistantBounds, 'width' | 'height'>>, viewport: { readonly width: number; readonly height: number }) {
  const maxWidth = Math.max(1, viewport.width - 16)
  const maxHeight = Math.max(1, viewport.height - 32)
  const width = Math.min(maxWidth, Math.max(Math.min(320, maxWidth), position.width ?? Math.min(440, viewport.width - 24)))
  const height = Math.min(maxHeight, Math.max(Math.min(360, maxHeight), position.height ?? Math.min(660, viewport.height - 48)))
  return { x: Math.max(8, Math.min(position.x, viewport.width - width - 8)),
    y: Math.max(24, Math.min(position.y, viewport.height - height - 8)), width, height }
}

/** 拉动边缘时固定对侧，在最小尺寸和视口范围内缩放。 */
export function resizeAssistant(start: AssistantBounds, edge: AssistantResizeEdge, dx: number, dy: number,
  viewport: { readonly width: number; readonly height: number }): AssistantBounds {
  const minWidth = Math.min(320, Math.max(1, viewport.width - 16))
  const minHeight = Math.min(360, Math.max(1, viewport.height - 32))
  let left = start.x, right = start.x + start.width, top = start.y, bottom = start.y + start.height
  if (edge.includes('w')) left = Math.max(8, Math.min(start.x + dx, right - minWidth))
  if (edge.includes('e')) right = Math.min(viewport.width - 8, Math.max(right + dx, left + minWidth))
  if (edge.includes('n')) top = Math.max(24, Math.min(start.y + dy, bottom - minHeight))
  if (edge.includes('s')) bottom = Math.min(viewport.height - 8, Math.max(bottom + dy, top + minHeight))
  return { x: left, y: top, width: right - left, height: bottom - top }
}
