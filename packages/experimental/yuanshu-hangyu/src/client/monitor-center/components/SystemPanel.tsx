/** 右侧底部系统接入健康卡片，展示外部系统的数据状态与延迟。 */

import { useLocaleText } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { SystemView } from '../model.ts'
import css from '../monitor-center.module.css'

/** 系统接入卡片属性。 */
export interface SystemPanelProps {
  readonly systems: readonly SystemView[]
}

/** 渲染异构系统接入状态列表。 */
export function SystemPanel({ systems }: SystemPanelProps) {
  const t = useLocaleText()
  return (
    <section className={css.card} aria-label={t('monitor.systems.title')}>
      <div className={css.cardHead}>
        <span className={css.cardTitle}>{t('monitor.systems.title')}</span>
        <span className={css.cardHint}>{t('monitor.systems.hint')}</span>
      </div>
      <div className={css.systemList}>
        {systems.map(system => (
          <div key={system.id} className={css.systemRow}>
            <div className={css.systemTop}>
              <span className={css.systemName}>{system.name}</span>
              <span className={css.badge} data-tone={system.tone}>{system.stateLabel}</span>
              <span className={css.systemLatency}>{system.latency}</span>
            </div>
            <span className={css.systemDetail}>{system.detail}</span>
          </div>
        ))}
      </div>
    </section>
  )
}
