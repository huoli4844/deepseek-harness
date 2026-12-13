/** AI 入口位置的本机存储；失败时保留默认布局，不访问账号、会话或后台。 */
import type { LauncherPosition } from './launcher-position.ts'
const key = 'yuanshu-ai-assistant-launcher-position'
/** 只恢复有限的数值坐标，损坏配置忽略。 */
export function readLauncherPosition(): LauncherPosition | undefined {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (typeof raw !== 'object' || raw === null) return undefined
    const x: unknown = Reflect.get(raw, 'x'), y: unknown = Reflect.get(raw, 'y')
    return typeof x === 'number' && Number.isFinite(x) && typeof y === 'number' && Number.isFinite(y) ? { x, y } : undefined
  } catch { return undefined }
}
/** 仅保存几何偏好，存储不可用时拖动仍然生效。 */
export function saveLauncherPosition(point: LauncherPosition): void {
  try { localStorage.setItem(key, JSON.stringify(point)) } catch { /* 本机存储受限不阻断问答。 */ }
}
