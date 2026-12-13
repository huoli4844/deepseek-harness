/** 独立反馈插件客户端入口；挂载全局浮层，不注册工作台页面或后台请求。 */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-ui-layout/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import { resolveSlotLabel } from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from '@deepseek-ai/dsh-client-ui-sidebar/client'
import { FeedbackOverlay } from './FeedbackOverlay.tsx'
import { isHangyuTenant } from '@deepseek-ai/dsh-yuanshu-platform-core/client'

/** 仅依赖 Harness 原生插槽。 */
export const inject = ['slots']
/** 注册唯一全局入口，随插件卸载自动移除。 */
export function apply(ctx: Context): void {
  if (isHangyuTenant()) return
  ctx.slots.inject('shell.overlay', () => ctx.slots.register({
    name: 'shell.overlay', id: 'yuanshu-feedback',
    inject: () => ({ pageTitle: (id: string) => {
      const entry = ctx.slots.entriesOfSlot('sidebar.panellist').find(item => item.options.id === id)
      return resolveSlotLabel(entry?.options.label) ?? '当前页面'
    } }),
  }, FeedbackOverlay))
}
