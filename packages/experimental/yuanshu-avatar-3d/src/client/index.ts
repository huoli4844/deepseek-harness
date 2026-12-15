/** 3D 数字人插件注册：把形象浮层挂到原生外壳；并把「数字人形象」设置分区接入原生设置页。 */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-ui-layout/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type {} from '@deepseek-ai/dsh-client-ui-settings/client'
import type {} from '@deepseek-ai/dsh-client-ui-slots/client'
import { createAvatarEnabledStore } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { AvatarHost, AvatarSettingsHost } from './AvatarHost.tsx'

/** 插件等待插槽与问答服务就绪；形象本身不依赖会话与授权。 */
export const inject = ['slots', 'yuanshuAssistant']

/** 在原生全局浮层注册 3D 形象与形象设置分区，生命周期随插件注册和卸载。 */
export function apply(ctx: Context): void {
  const assistant = ctx.yuanshuAssistant
  const enabled = createAvatarEnabledStore()
  ctx.slots.inject('shell.overlay', () => ctx.slots.register({
    name: 'shell.overlay', id: 'yuanshu-avatar-3d',
    inject: () => ({ assistant, hooks: { enabled } }),
  }, AvatarHost))
  ctx.slots.inject('settings.section', () => ctx.slots.register({
    name: 'settings.section', id: 'yuanshu-avatar-appearance', label: '数字人', order: 105,
    inject: () => ({ assistant, hooks: { enabled }, setEnabled: enabled.set }),
  }, AvatarSettingsHost))
}
