/** 业务证据链弹窗：上方并列展示三类业务证据，下方汇聚为分析并输出助手回复。 */

import { useEffect, useMemo, useRef } from 'react'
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
  return (
    <article className={css.category} data-status={category.status} aria-label={`${category.label}检索结果`}>
      <header className={css.categoryHead}>
        <span className={css.categoryGlyph} data-kind={category.id} aria-hidden="true">{category.glyph}</span>
        <span className={css.categoryLabel}>{category.label}</span>
        <span className={css.status} data-status={category.status}>{category.statusLabel}</span>
      </header>
      <div className={css.metrics}>
        <span className={css.metric}>
          <span className={css.metricLabel}>已检索</span>{' '}
          <strong>{category.candidateCount}</strong>{' '}
          <span className={css.metricUnit}>{category.unit}</span>
        </span>
        <span className={`${css.metric} ${css.metricAdopted}`}>
          <span className={css.metricLabel}>采用</span>{' '}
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
  const readTrajectory = useTrajectory ?? EMPTY_TRAJECTORY
  const snapshot = readTrajectory(value => value)
  const model = useMemo(() => buildEvidenceChain(snapshot, flows), [snapshot, flows])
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
      <section className={css.dialog} role="dialog" aria-modal="true" aria-label="证据链">
        <header className={css.header}>
          <div className={css.heading}>
            <h2 className={css.title}>业务证据链 · 当前轮次</h2>
            <p className={css.subtitle}>由当前会话真实轨迹归纳 · 只读</p>
          </div>
          <button type="button" className={css.close} aria-label="关闭证据链" onClick={onClose}>×</button>
        </header>
        <div className={css.summaryBar}>
          <span>{model.summary}</span>
          {model.hasRunning ? <span className={css.live}>实时更新中</span> : null}
        </div>
        {model.isEmpty ? (
          <div className={css.empty} role="status">
            <strong>暂无可追溯的业务证据</strong>
            <p>当前轮次还没有业务数据集、业务口径或业务工具检索记录。发起业务查询后会按真实证据动态生成。</p>
          </div>
        ) : (
          <div ref={bodyRef} className={css.body} aria-label="业务证据链流程">
            <section className={css.evidenceSection} aria-label="业务证据检索">
              <header className={css.sectionHead}>
                <span className={css.sectionTitle}>业务证据检索</span>
                <span className={css.sectionHint}>本体、SOP 流程与业务数据集并行检索，完成后汇入分析</span>
              </header>
              <div className={css.categoryGrid}>
                {model.categories.map(category => <CategoryCard key={category.id} category={category} />)}
              </div>
            </section>
            {model.analysis !== undefined || model.output !== undefined ? (
              <div className={css.flowDown} aria-hidden="true">
                <span className={css.flowLine} />
                <span className={css.flowLabel}>汇总输入</span>
                <span className={css.flowArrow}>↓</span>
                <span className={css.flowLine} />
              </div>
            ) : null}
            <div className={css.resultRow}>
              {model.analysis !== undefined ? (
                <article className={css.analysisCard} data-status={model.analysis.status} aria-label={model.analysis.title}>
                  <header className={css.categoryHead}>
                    <span className={css.categoryGlyph} data-kind="analysis" aria-hidden="true">析</span>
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
                  <span className={css.arrowLabel}>生成回答</span>
                  <span className={css.arrowLine}>→</span>
                </span>
              ) : null}
              {model.output !== undefined ? (
                <article className={css.outputCard} data-status={model.output.status} aria-label={model.output.title}>
                  <header className={css.categoryHead}>
                    <span className={css.categoryGlyph} data-kind="output" aria-hidden="true">出</span>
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
