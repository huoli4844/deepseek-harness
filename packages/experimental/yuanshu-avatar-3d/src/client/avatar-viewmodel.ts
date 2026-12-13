/** 形象浮层的展示模型：把加载状态映射为界面文案与可见性，纯函数。 */
import type { AvatarLoadState, AvatarModelKind } from './avatar-model.ts'

/** 形象浮层渲染所需的全部展示参数。 */
export interface AvatarOverlayView {
  readonly statusText: string
  readonly showCanvas: boolean
  readonly showImage: boolean
  readonly showActions: boolean
}

/** 状态判定输入：渲染能力、形象类型、字节是否就绪与加载进度。 */
export interface AvatarOverlayInput {
  readonly webgl: boolean
  readonly load: AvatarLoadState
  readonly hasModel: boolean
  readonly kind: AvatarModelKind
}

/** 纯映射：容器只消费输出，不重复判断状态。 */
export function avatarOverlayView(input: AvatarOverlayInput): AvatarOverlayView {
  if (input.load === 'loading') {
    return { statusText: '正在加载形象…', showCanvas: input.kind === 'vrm' && input.webgl, showImage: false, showActions: true }
  }
  if (input.load === 'failed') {
    return { statusText: '形象加载失败，请在设置的「数字人形象」中重新选择', showCanvas: false, showImage: false, showActions: true }
  }
  if (!input.hasModel) {
    const statusText = input.webgl ? '请在设置的「数字人形象」中选择形象' : '当前环境不支持 3D 渲染，可选择 2D 立绘形象'
    return { statusText, showCanvas: false, showImage: false, showActions: true }
  }
  if (input.kind === 'image') {
    return { statusText: '', showCanvas: false, showImage: true, showActions: true }
  }
  if (!input.webgl) {
    return { statusText: '当前环境不支持 3D 渲染', showCanvas: false, showImage: false, showActions: true }
  }
  return { statusText: '', showCanvas: true, showImage: false, showActions: true }
}
