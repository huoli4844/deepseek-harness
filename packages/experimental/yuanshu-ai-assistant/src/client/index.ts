/** 智能问答插件注册：仅挂载全局浮窗，使用已授权会话服务，不接管主页面导航。 */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import type {} from '@deepseek-ai/dsh-client-ui-layout/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type {} from '@deepseek-ai/dsh-client-ui-conversation/client'
import type {} from '@deepseek-ai/dsh-client-ui-workspace/client'
import type { ComponentProps } from 'react'
import { createElement } from 'react'
import { createLocaleScope, type AssistantService } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { Conversation } from './Conversation.tsx'
import { AssistantOverlay } from './AssistantOverlay.tsx'
import { en, zh } from './locales.ts'

declare module '@deepseek-ai/dsh-client-ui-slots/client' {
  interface LocaleNamespaceMap {
    /** 智能问答浮窗标题、状态、错误提示与工作区选择文案。 */
    'yuanshu.aiAssistant': keyof typeof en
  }
  interface SlotMap {
    /** 独立问答的原生会话内容，不依赖岗位主面板的子插槽声明。 */
    'yuanshu.ai.conversation': { kind: 'single'; scope: 'session' }
  }
}

declare module '@deepseek-ai/cordis' { interface Context { yuanshuAssistant: AssistantService } }
/** 插件等待授权会话能力就绪，关闭插件时清理全局浮窗。 */
export const inject = ['slots', 'locale', 'yuanshuAssistant']
/** 将可移动问答挂载到原生全局浮层，生命周期随插件注册和卸载。 */
export function apply(ctx: Context): void {
  const service = ctx.yuanshuAssistant
  ctx.effect(() => { service.active.set(true); return () => { service.active.set(false) } })
  ctx.effect(() => ctx.locale.register('yuanshu.aiAssistant', { en, zh }), 'yuanshu-ai-assistant: locale')
  const { Provider } = createLocaleScope(ctx.locale, 'yuanshu.aiAssistant')
  function ScopedAssistantOverlay(props: ComponentProps<typeof AssistantOverlay>) {
    return createElement(Provider, null, createElement(AssistantOverlay, props))
  }
  ctx.slots.inject('shell.overlay', () => ctx.slots.register({
    name: 'shell.overlay', id: 'yuanshu-ai-assistant',
    children: { 'yuanshu.ai.conversation': { kind: 'single', scope: 'session' } },
    inject: () => ({ service }),
  }, ScopedAssistantOverlay))
  ctx.slots.inject('yuanshu.ai.conversation', () => ctx.slots.register({
    name: 'yuanshu.ai.conversation',
  }, Conversation))
}
