/** 本机浮窗几何持久化；只读写布局，不访问后台或保存对话内容。 */
import type { FloatingAssistantBounds } from './floating-assistant-model.ts'

const key = 'yuanshu-workbench-floating-assistant-bounds'

/** 忽略损坏或无效的布局，交由视图模型生成初始窗口。 */
export function readFloatingAssistantBounds(): FloatingAssistantBounds | undefined {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (typeof value !== 'object' || value === null) return undefined
    const x: unknown = Reflect.get(value, 'x'), y: unknown = Reflect.get(value, 'y')
    const width: unknown = Reflect.get(value, 'width'), height: unknown = Reflect.get(value, 'height')
    if (typeof x !== 'number' || typeof y !== 'number' || typeof width !== 'number' || typeof height !== 'number'
      || ![x, y, width, height].every(Number.isFinite) || width <= 0 || height <= 0) return undefined
    return { x, y, width, height }
  } catch { return undefined }
}

/** 拖动或缩放结束后保存，存储不可用时不影响本次交互。 */
export function saveFloatingAssistantBounds(bounds: FloatingAssistantBounds): void {
  try { localStorage.setItem(key, JSON.stringify(bounds)) } catch { /* 存储受限时仍允许调整。 */ }
}
