/** 3D 数字人插件注册：把形象浮层挂到原生外壳；并把「数字人形象」设置分区接入原生设置页。 */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import type {} from '@deepseek-ai/dsh-client-ui-layout/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type {} from '@deepseek-ai/dsh-client-ui-settings/client'
import type {} from '@deepseek-ai/dsh-client-ui-slots/client'
import { createElement, type ComponentProps } from 'react'
import { createAvatarEnabledStore, createLocaleScope } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { AvatarHost, AvatarSettingsHost } from './AvatarHost.tsx'
import { AVATAR_3D_NAMESPACE, en, zh } from './locales.ts'

declare module '@deepseek-ai/dsh-client-ui-slots/client' {
  interface LocaleNamespaceMap {
    /** 数字人设置分区与形象浮层文案。 */
    'yuanshu.avatar3d': keyof typeof en
  }
}

/** 插件等待插槽、语言与问答服务就绪；形象本身不依赖会话与授权。 */
export const inject = ['slots', 'locale', 'yuanshuAssistant']

/** 在原生全局浮层注册 3D 形象与形象设置分区，生命周期随插件注册和卸载。 */
export function apply(ctx: Context): void {
  const assistant = ctx.yuanshuAssistant
  const enabled = createAvatarEnabledStore()
  ctx.effect(() => ctx.locale.register(AVATAR_3D_NAMESPACE, { en, zh }), 'yuanshu-avatar-3d: locale')
  const { Provider, t } = createLocaleScope(ctx.locale, AVATAR_3D_NAMESPACE)
  function ScopedAvatarHost(props: ComponentProps<typeof AvatarHost>) {
    return createElement(Provider, null, createElement(AvatarHost, props))
  }
  function ScopedAvatarSettingsHost(props: ComponentProps<typeof AvatarSettingsHost>) {
    return createElement(Provider, null, createElement(AvatarSettingsHost, props))
  }
  ctx.slots.inject('shell.overlay', () => ctx.slots.register({
    name: 'shell.overlay', id: 'yuanshu-avatar-3d',
    inject: () => ({ assistant, hooks: { enabled } }),
  }, ScopedAvatarHost))
  ctx.slots.inject('settings.section', () => ctx.slots.register({
    name: 'settings.section', id: 'yuanshu-avatar-appearance', label: () => t('settings.section'), order: 105,
    inject: () => ({ assistant, hooks: { enabled }, setEnabled: enabled.set }),
  }, ScopedAvatarSettingsHost))
}
