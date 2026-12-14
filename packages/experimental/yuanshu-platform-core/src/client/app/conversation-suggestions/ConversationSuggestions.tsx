/** 元枢新对话开场卡片；只渲染视图模型并把选中问题交回插件容器。 */
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import { conversationStarterSource } from './source.ts'
import { nonemptyConversationStarterGroups, visibleConversationStarters } from './viewmodel.ts'
import css from './ConversationSuggestions.module.css'

/** 开场卡片通过插槽获得输入区状态与提问回调。 */
export type ConversationSuggestionsProps = PropsRuntime<'conversation.hero.suggestions'> & {
  readonly onSelectPrompt: (prompt: string) => void
}

/**
 * 展示静态问题卡片；草稿开始编辑或附件加入后隐藏。
 * @param props - 当前会话输入状态与插件提供的提问动作。
 * @returns 空白会话的问题入口，或无内容时的空节点。
 */
export function ConversationSuggestions({ session, input, onSelectPrompt }: ConversationSuggestionsProps) {
  if (!visibleConversationStarters(session, input)) return null
  const groups = nonemptyConversationStarterGroups(conversationStarterSource.read())
  if (groups.length === 0) return null

  return (
    <section className={css.root} aria-label="新对话场景问题" data-yuanshu-conversation-starters>
      {groups.map(group => (
        <div className={css.group} key={group.id}>
          <h2 className={css.title}>{group.title}</h2>
          {group.starters[0]?.presentation === 'card' ? (
            <div className={css.cards}>
              {group.starters.map(starter => (
                <button className={starter.id === 'my-work' ? `${css.card} ${css.primary}` : css.card}
                  key={starter.id} type="button" onClick={() => { onSelectPrompt(starter.prompt) }}>
                  <span className={css.label}>{starter.label}</span>
                  <span className={css.prompt}>{starter.prompt}</span>
                </button>
              ))}
            </div>
          ) : (
            <div className={css.chips}>
              {group.starters.map(starter => (
                <button className={css.chip} key={starter.id} type="button" onClick={() => { onSelectPrompt(starter.prompt) }}>
                  {starter.label}
                </button>
              ))}
            </div>
          )}
        </div>
      ))}
    </section>
  )
}
