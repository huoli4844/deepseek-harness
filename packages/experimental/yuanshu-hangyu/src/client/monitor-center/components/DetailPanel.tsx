/** 右侧选中对象详情：解释状态、风险、影响范围、时间线与后续动作。 */

import { useLocaleText } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { DetailView } from '../model.ts'
import css from '../monitor-center.module.css'

/** 详情面板属性。 */
export interface DetailPanelProps {
  readonly detail: DetailView
}

/** 渲染订单或节点的详情面板。 */
export function DetailPanel({ detail }: DetailPanelProps) {
  const t = useLocaleText()
  const title = t(detail.kind === 'order' ? 'monitor.detail.order' : 'monitor.detail.node')
  return (
    <section className={`${css.card} ${css.growCard}`} aria-label={title}>
      <div className={css.cardHead}>
        <span className={css.cardTitle}>{title}</span>
        <span className={css.badge} data-tone={detail.tone}>{detail.badgeLabel}</span>
      </div>
      <div className={css.detailBody}>
        <h3 className={css.detailTitle}>{detail.title}</h3>
        <p className={css.detailSubtitle}>{detail.subtitle}</p>
        {detail.progress !== undefined && detail.progressLabel !== undefined ? (
          <div className={css.detailProgress}>
            <span className={css.progressTrack} aria-hidden="true">
              <span
                className={css.progressFill}
                data-tone={detail.tone}
                style={{ width: `${String(detail.progress)}%` }}
              />
            </span>
            <span className={css.progressValue}>{detail.progressLabel}</span>
          </div>
        ) : null}
        {detail.noticeTitle !== undefined && detail.noticeText !== undefined ? (
          <div className={css.noticeBox} data-tone={detail.tone}>
            <span className={css.noticeTitle}>{detail.noticeTitle}</span>
            <p className={css.noticeText}>{detail.noticeText}</p>
          </div>
        ) : null}
        <dl className={css.detailRows}>
          {detail.rows.map(row => (
            <div key={row.label} className={css.detailRow}>
              <dt className={css.detailLabel}>{row.label}</dt>
              <dd className={css.detailValue}>{row.value}</dd>
            </div>
          ))}
        </dl>
        {detail.timeline.length > 0 ? (
          <div className={css.timeline}>
            <span className={css.sectionTitle}>{t('monitor.detail.recent')}</span>
            {detail.timeline.map(item => (
              <div key={item.id} className={css.timelineItem}>
                <span className={css.timelineDot} data-tone={item.tone} aria-hidden="true" />
                <span className={css.timelineTime}>{item.time}</span>
                <span className={css.timelineText}>{item.summary}</span>
              </div>
            ))}
          </div>
        ) : null}
        <div className={css.actionRow}>
          <button type="button" className={css.actionButton} disabled title={detail.actionNote}>{t('monitor.detail.confirm')}</button>
          <button type="button" className={css.actionButton} disabled title={detail.actionNote}>{t('monitor.detail.dispatch')}</button>
          <button type="button" className={css.actionButton} disabled title={detail.actionNote}>{t('monitor.detail.source')}</button>
        </div>
        <p className={css.actionNote}>{detail.actionNote}</p>
      </div>
    </section>
  )
}
