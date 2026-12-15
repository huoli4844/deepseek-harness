/** 将航宇问答挂到宿主全局浮层，避免每个业务主面板重复声明子插槽。 */
import type { PropsRenderSlots } from '@deepseek-ai/dsh-client-ui-slots/client'

/** 在全局浮层中渲染唯一的航宇问答实例。
 * @param props - 宿主授权的问答子插槽。
 * @returns 航宇问答浮层。
 */
export function AssistantOverlay({ renderSlot }: PropsRenderSlots<'yuanshu.hangyu.assistant'>) {
  return renderSlot('yuanshu.hangyu.assistant', {})
}
