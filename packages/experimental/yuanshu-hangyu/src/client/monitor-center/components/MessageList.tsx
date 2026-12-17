/** 左侧待办与消息队列：优先呈现待我处理的消息，点击可定位关联订单。 */

import type { MessageView } from '../model.ts'
import css from '../monitor-center.module.css'

/** 待办与消息列表属性。 */
export interface MessageListProps {
  readonly rows: readonly MessageView[]
  readonly counts: { readonly action: number; readonly all: number }
  readonly scope: 'action' | 'all'
  readonly selectedOrderId?: string | undefined
  readonly onScopeChange: (scope: 'action' | 'all') => void
  readonly onSelectEntity: (entityId: string) => void
}

/** 渲染待办与消息列表。 */
export function MessageList({
  rows, counts, scope, selectedOrderId, onScopeChange, onSelectEntity,
}: MessageListProps) {
  return (
    <section className={`${css.card} ${css.growCard}`} aria-label="待办与消息">
      <div className={css.cardHead}>
        <span className={css.cardTitle}>待办与消息</span>
        <span className={css.cardHint} title="与当前选中订单相关或等待人工处理的消息">按对象聚合</span>
      </div>
      <div className={css.tabs} role="tablist" aria-label="消息范围">
        <button
          type="button"
          role="tab"
          className={`${css.tab}${scope === 'action' ? ` ${css.tabActive}` : ''}`}
          aria-selected={scope === 'action'}
          onClick={() => { onScopeChange('action') }}
        >
          待我处理 <span>{counts.action}</span>
        </button>
        <button
          type="button"
          role="tab"
          className={`${css.tab}${scope === 'all' ? ` ${css.tabActive}` : ''}`}
          aria-selected={scope === 'all'}
          onClick={() => { onScopeChange('all') }}
        >
          全部 <span>{counts.all}</span>
        </button>
      </div>
      <div className={css.messageList}>
        {rows.length === 0 ? <p className={css.emptyState}>当前范围内没有待办消息。</p> : null}
        {rows.map(message => (
          <button
            key={message.id}
            type="button"
            className={`${css.messageItem}${selectedOrderId === message.entityId ? ` ${css.messageSelected}` : ''}`}
            onClick={() => { onSelectEntity(message.entityId) }}
          >
            <span className={css.messageDot} data-tone={message.tone} aria-hidden="true" />
            <span className={css.messageBody}>
              <span className={css.messageSummary}>{message.summary}</span>
              <span className={css.messageMeta}>
                <span className={css.messageEntity}>{message.entityLabel}</span>
                <span className={css.messageTime}>{message.time}</span>
                <span>{message.severityLabel}</span>
                {message.needsAction && !message.handled ? <span className={css.messageAction}>待处理</span> : null}
              </span>
            </span>
          </button>
        ))}
      </div>
    </section>
  )
}
