/** 新对话插件客户端；注册原生建议插槽，不改宿主布局、自动发送或读取其他人会话。 */
import type { Context } from '@deepseek-ai/cordis'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type {} from '@deepseek-ai/dsh-client-ui-conversation/client'
import type {} from '@deepseek-ai/dsh-api-session-controller/client'
import { isHangyuTenant } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { Suggestions } from './Suggestions.tsx'
import { readSuggestions } from './source.ts'
import { showSuggestions } from './viewmodel.ts'

/** 原生会话与插槽是本插件唯一运行依赖。 */
export const inject = ['slots', 'sessions']

function Home(props: PropsRuntime<'conversation.hero.suggestions'> & { readonly onSelect: (prompt: string) => void }) {
  if (!showSuggestions(props)) return null
  return <Suggestions groups={readSuggestions()} onSelect={props.onSelect} />
}

/** 在航宇空白主对话中装配建议，卸载时释放注册。 */
export function apply(ctx: Context): void {
  if (!isHangyuTenant()) return
  ctx.effect(() => ctx.slots.inject('conversation.hero.suggestions', () => ctx.slots.register({
    name: 'conversation.hero.suggestions', id: 'yuanshu-conversation-home',
    inject: (sessionId: SessionId) => ({ onSelect: (prompt: string) => {
      const scope = ctx.sessions.scope(sessionId)
      const binding = ctx.sessions.binding(sessionId)
      const conversation = scope?.get('conversation')
      if (!scope || !binding || !conversation) return
      const result = conversation.input.requestDraftInitialization(binding, { prompt, whenDraftExists: 'keep' })
      if (result === 'applied') conversation.input.for(scope).focus()
    } }),
  }, Home)), 'yuanshu-conversation-home: suggestions')
}
