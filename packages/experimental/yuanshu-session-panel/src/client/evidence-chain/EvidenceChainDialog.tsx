/** 业务证据链弹窗：上方并列展示三类业务证据，下方汇聚为分析并输出助手回复。 */

import { useEffect, useMemo, useRef } from 'react'
import { useLocaleId, useLocaleText } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { OntologyFlow } from '../ontology-flow/model.ts'
import type { EvidenceCategoryView, TrajectorySelector, TrajectorySnapshotLike } from './model.ts'
import { buildEvidenceChain } from './viewmodel.ts'
import css from './evidence-chain.module.css'

const EMPTY_SNAPSHOT: TrajectorySnapshotLike = { eventNodes: [], runningCalls: [] }
const EMPTY_TRAJECTORY: TrajectorySelector = selector => selector(EMPTY_SNAPSHOT)

/** 业务证据链弹窗属性。 */
export interface EvidenceChainDialogProps {
  readonly flows: readonly OntologyFlow[]
  readonly useTrajectory?: TrajectorySelector | undefined
  readonly onClose: () => void
}

function CategoryCard({ category }: { readonly category: EvidenceCategoryView }) {
  const t = useLocaleText()
  return (
    <article className={css.category} data-status={category.status}
      aria-label={t('evidence.category.resultsLabel', { label: category.label })}>
      <header className={css.categoryHead}>
        <span className={css.categoryGlyph} data-kind={category.id} aria-hidden="true">{category.glyph}</span>
        <span className={css.categoryLabel}>{category.label}</span>
        <span className={css.status} data-status={category.status}>{category.statusLabel}</span>
      </header>
      <div className={css.metrics}>
        <span className={css.metric}>
          <span className={css.metricLabel}>{t('evidence.metric.retrieved')}</span>{' '}
          <strong>{category.candidateCount}</strong>{' '}
          <span className={css.metricUnit}>{category.unit}</span>
        </span>
        <span className={`${css.metric} ${css.metricAdopted}`}>
          <span className={css.metricLabel}>{t('evidence.metric.adopted')}</span>{' '}
          <strong>{category.adoptedCount}</strong>{' '}
          <span className={css.metricUnit}>{category.unit}</span>
        </span>
      </div>
      {category.adopted.length === 0 ? (
        <p className={css.categoryEmpty}>{category.emptyText}</p>
      ) : category.id === 'dataset' ? (
        <ul className={css.datasetList}>
          {category.adopted.map(item => (
            <li key={item.id} className={css.datasetItem}>
              <div className={css.itemHead}>
                <span className={css.itemTitle}>{item.title}</span>
                {item.subtitle !== '' ? <span className={css.itemSubtitle}>{item.subtitle}</span> : null}
              </div>
              <p className={css.itemSummary}>{item.summary}</p>
            </li>
          ))}
        </ul>
      ) : (
        <ul className={css.chipList}>
          {category.adopted.map(item => (
            <li key={item.id} className={css.chip} data-kind={category.id}
              title={`${item.title}${item.subtitle === '' ? '' : ` · ${item.subtitle}`}${item.summary === '' ? '' : ` · ${item.summary}`}`}>
              <span className={css.chipTitle}>{item.title}</span>
              {item.subtitle !== '' ? <span className={css.chipSubtitle}>{item.subtitle}</span> : null}
            </li>
          ))}
        </ul>
      )}
    </article>
  )
}

/** 渲染真实会话轨迹生成的业务证据链弹窗。 */
export function EvidenceChainDialog({ flows, useTrajectory, onClose }: EvidenceChainDialogProps) {
  const t = useLocaleText()
  const localeId = useLocaleId()
  const readTrajectory = useTrajectory ?? EMPTY_TRAJECTORY
  const snapshot = readTrajectory(value => value)
  const model = useMemo(() => buildEvidenceChain(snapshot, flows, t), [snapshot, flows, t, localeId])
  const bodyRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const close = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      onClose()
    }
    window.addEventListener('keydown', close)
    return () => { window.removeEventListener('keydown', close) }
  }, [onClose])

  useEffect(() => {
    const body = bodyRef.current
    if (body !== null) body.scrollTop = 0
  }, [model.summary])

  return (
    <div className={css.overlay} role="presentation"
      onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <section className={css.dialog} role="dialog" aria-modal="true" aria-label={t('evidence.dialog.ariaLabel')}>
        <header className={css.header}>
          <div className={css.heading}>
            <h2 className={css.title}>{t('evidence.dialog.title')}</h2>
            <p className={css.subtitle}>{t('evidence.dialog.subtitle')}</p>
          </div>
          <button type="button" className={css.close} aria-label={t('evidence.dialog.close')} onClick={onClose}>×</button>
        </header>
        <div className={css.summaryBar}>
          <span>{model.summary}</span>
          {model.hasRunning ? <span className={css.live}>{t('evidence.dialog.live')}</span> : null}
        </div>
        {model.isEmpty ? (
          <div className={css.empty} role="status">
            <strong>{t('evidence.dialog.emptyTitle')}</strong>
            <p>{t('evidence.dialog.emptyBody')}</p>
          </div>
        ) : (
          <div ref={bodyRef} className={css.body} aria-label={t('evidence.dialog.bodyLabel')}>
            <section className={css.evidenceSection} aria-label={t('evidence.section.label')}>
              <header className={css.sectionHead}>
                <span className={css.sectionTitle}>{t('evidence.section.label')}</span>
                <span className={css.sectionHint}>{t('evidence.section.hint')}</span>
              </header>
              <div className={css.categoryGrid}>
                {model.categories.map(category => <CategoryCard key={category.id} category={category} />)}
              </div>
            </section>
            {model.analysis !== undefined || model.output !== undefined ? (
              <div className={css.flowDown} aria-hidden="true">
                <span className={css.flowLine} />
                <span className={css.flowLabel}>{t('evidence.flow.merge')}</span>
                <span className={css.flowArrow}>↓</span>
                <span className={css.flowLine} />
              </div>
            ) : null}
            <div className={css.resultRow}>
              {model.analysis !== undefined ? (
                <article className={css.analysisCard} data-status={model.analysis.status} aria-label={model.analysis.title}>
                  <header className={css.categoryHead}>
                    <span className={css.categoryGlyph} data-kind="analysis" aria-hidden="true">{t('evidence.analysis.glyph')}</span>
                    <span className={css.categoryLabel}>{model.analysis.title}</span>
                    <span className={css.status} data-status={model.analysis.status}>{model.analysis.statusLabel}</span>
                  </header>
                  <p className={css.analysisSummary}>{model.analysis.summary}</p>
                  <ul className={css.pointList}>
                    {model.analysis.points.map(point => <li key={point}>{point}</li>)}
                  </ul>
                </article>
              ) : null}
              {model.analysis !== undefined && model.output !== undefined ? (
                <span className={css.resultArrow} aria-hidden="true">
                  <span className={css.arrowLabel}>{t('evidence.flow.generate')}</span>
                  <span className={css.arrowLine}>→</span>
                </span>
              ) : null}
              {model.output !== undefined ? (
                <article className={css.outputCard} data-status={model.output.status} aria-label={model.output.title}>
                  <header className={css.categoryHead}>
                    <span className={css.categoryGlyph} data-kind="output" aria-hidden="true">{t('evidence.output.glyph')}</span>
                    <span className={css.categoryLabel}>{model.output.title}</span>
                    <span className={css.status} data-status={model.output.status}>{model.output.statusLabel}</span>
                  </header>
                  <p className={css.outputSummary}>{model.output.summary}</p>
                  <p className={css.outputBody}>{model.output.body}</p>
                </article>
              ) : null}
            </div>
          </div>
        )}
      </section>
    </div>
  )
}
