/** 左侧待办与消息队列：优先呈现待我处理的消息，点击可定位关联订单。 */

import { useLocaleText } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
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
  const t = useLocaleText()
  return (
    <section className={`${css.card} ${css.growCard}`} aria-label={t('monitor.messages.title')}>
      <div className={css.cardHead}>
        <span className={css.cardTitle}>{t('monitor.messages.title')}</span>
        <span className={css.cardHint} title={t('monitor.messages.hint')}>{t('monitor.messages.aggregate')}</span>
      </div>
      <div className={css.tabs} role="tablist" aria-label={t('monitor.messages.scope')}>
        <button
          type="button"
          role="tab"
          className={`${css.tab}${scope === 'action' ? ` ${css.tabActive}` : ''}`}
          aria-selected={scope === 'action'}
          onClick={() => { onScopeChange('action') }}
        >
          {t('monitor.messages.action')} <span>{counts.action}</span>
        </button>
        <button
          type="button"
          role="tab"
          className={`${css.tab}${scope === 'all' ? ` ${css.tabActive}` : ''}`}
          aria-selected={scope === 'all'}
          onClick={() => { onScopeChange('all') }}
        >
          {t('monitor.messages.all')} <span>{counts.all}</span>
        </button>
      </div>
      <div className={css.messageList}>
        {rows.length === 0 ? <p className={css.emptyState}>{t('monitor.messages.empty')}</p> : null}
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
                {message.needsAction && !message.handled ? <span className={css.messageAction}>{t('monitor.messages.pending')}</span> : null}
              </span>
            </span>
          </button>
        ))}
      </div>
    </section>
  )
}
