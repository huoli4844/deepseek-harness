/** 智能运营监控顶部工具栏：展示范围、班次、搜索与数据口径。 */

import type { ReactNode } from 'react'
import { IconSearchOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { useLocaleText } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { MonitorMeta } from '../model.ts'
import css from '../monitor-center.module.css'

/** 顶部工具栏属性。 */
export interface MonitorHeaderProps {
  readonly meta: MonitorMeta
  readonly query: string
  readonly pendingCount: number
  readonly leading?: ReactNode
  readonly onQueryChange: (value: string) => void
}

/** 渲染全局范围、搜索框和演示数据标识。 */
export function MonitorHeader({ meta, query, pendingCount, leading, onQueryChange }: MonitorHeaderProps) {
  const t = useLocaleText()
  return (
    <header className={css.header}>
      {leading}
      <div className={css.headerScope}>
        <span className={css.scopeLabel}>{t('monitor.header.scope')}</span>
        <strong className={css.scopeValue}>{meta.scopeLabel}</strong>
        <span className={css.shift}>{meta.shiftLabel}</span>
      </div>
      <label className={css.search}>
        <span className={css.searchIcon} aria-hidden="true"><IconSearchOutlineRegular size={14} /></span>
        <input
          className={css.searchInput}
          type="search"
          value={query}
          placeholder={t('monitor.header.search')}
          aria-label={t('monitor.header.search')}
          onChange={(event) => { onQueryChange(event.target.value) }}
        />
      </label>
      <div className={css.headerMeta}>
        <span className={css.demoBadge} title={meta.snapshotLabel}>{t('monitor.header.demo')}</span>
        <span className={css.pendingBadge}>{t('monitor.header.pending', { count: pendingCount })}</span>
      </div>
    </header>
  )
}
