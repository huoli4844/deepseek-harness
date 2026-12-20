/** 形象浮层的展示模型：把加载状态映射为界面文案与可见性，纯函数。 */
import type { LocaleText } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { AvatarLoadState, AvatarModelKind } from './avatar-model.ts'
import { defaultZhText } from './locales.ts'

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

/**
 * 纯映射：容器只消费输出，不重复判断状态。
 * @param input - 渲染能力、形象类型、字节状态与加载进度。
 * @param t - 当前语言的翻译函数，缺省回退中文。
 * @returns 浮层文案与各区域可见性。
 */
export function avatarOverlayView(input: AvatarOverlayInput, t: LocaleText = defaultZhText): AvatarOverlayView {
  if (input.load === 'loading') {
    return { statusText: t('overlay.status.loading'), showCanvas: input.kind === 'vrm' && input.webgl, showImage: false, showActions: true }
  }
  if (input.load === 'failed') {
    return { statusText: t('overlay.status.failed'), showCanvas: false, showImage: false, showActions: true }
  }
  if (!input.hasModel) {
    const statusText = input.webgl ? t('overlay.status.choose') : t('overlay.status.no3d')
    return { statusText, showCanvas: false, showImage: false, showActions: true }
  }
  if (input.kind === 'image') {
    return { statusText: '', showCanvas: false, showImage: true, showActions: true }
  }
  if (!input.webgl) {
    return { statusText: t('overlay.status.no3dOnly'), showCanvas: false, showImage: false, showActions: true }
  }
  return { statusText: '', showCanvas: true, showImage: false, showActions: true }
}
