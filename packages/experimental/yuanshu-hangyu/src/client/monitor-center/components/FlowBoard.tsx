/** 中央运营态势画布：支持当前订单链路、全订单泳道和异常节点三种视图。 */

import { Fragment } from 'react'
import type { ExceptionView, FlowView, LaneView, ViewMode } from '../model.ts'
import css from '../monitor-center.module.css'

/** 中央态势画布属性。 */
export interface FlowBoardProps {
  readonly viewMode: ViewMode
  readonly flow?: FlowView
  readonly lanes: readonly LaneView[]
  readonly exceptions: readonly ExceptionView[]
  readonly onViewModeChange: (mode: ViewMode) => void
  readonly onSelectOrder: (orderId: string) => void
  readonly onSelectNode: (nodeId: string) => void
}

const VIEW_OPTIONS: readonly { readonly id: ViewMode; readonly label: string }[] = [
  { id: 'current', label: '当前订单' },
  { id: 'overview', label: '全景' },
  { id: 'exceptions', label: '仅异常' },
]

function ViewSwitch({ viewMode, onViewModeChange }: Pick<FlowBoardProps, 'viewMode' | 'onViewModeChange'>) {
  return (
    <div className={css.viewSwitch} role="group" aria-label="态势视图模式">
      {VIEW_OPTIONS.map(option => (
        <button
          key={option.id}
          type="button"
          className={`${css.viewButton}${viewMode === option.id ? ` ${css.viewButtonActive}` : ''}`}
          aria-pressed={viewMode === option.id}
          onClick={() => { onViewModeChange(option.id) }}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

function NodeCard({ node, onSelectNode }: {
  readonly node: FlowView['stages'][number]['nodes'][number]
  readonly onSelectNode: (nodeId: string) => void
}) {
  return (
    <button
      type="button"
      className={`${css.nodeCard}${node.selected ? ` ${css.nodeCardSelected}` : ''}`}
      aria-pressed={node.selected}
      onClick={() => { onSelectNode(node.id) }}
    >
      <span className={css.nodeTop}>
        <span className={css.nodeGlyph} data-tone={node.tone} aria-hidden="true">{node.glyph}</span>
        <span className={css.nodeLabel}>{node.label}</span>
      </span>
      <span className={css.nodeMeta}>
        <span className={css.badge} data-tone={node.tone}>{node.stateLabel}</span>
        <span className={css.nodeOwner}>{node.owner}</span>
      </span>
      <span className={css.nodeDetail}>{node.detail}</span>
    </button>
  )
}

function CurrentFlow({ flow, onSelectNode }: {
  readonly flow: FlowView
  readonly onSelectNode: (nodeId: string) => void
}) {
  return (
    <div className={css.flowContent}>
      <div className={css.flowHeadline}>
        <span className={css.flowCode}>{flow.code}</span>
        <span className={css.flowName}>{flow.name}</span>
        <span className={css.badge} data-tone={flow.tone}>{flow.statusLabel}</span>
        <span className={css.flowProgress}>整体进度 {flow.progressLabel}</span>
      </div>
      <div className={css.flowScroll}>
        <div className={css.stages}>
          {flow.stages.map((stage, index) => (
            <Fragment key={stage.id}>
              {index > 0 ? <span className={css.stageArrow} aria-hidden="true">→</span> : null}
              <section className={css.stageColumn} aria-label={`${stage.label}阶段`}>
                <header className={css.stageHead}>
                  <span className={css.stageIndex}>{String(index + 1).padStart(2, '0')}</span>
                  <span className={css.stageName}>{stage.label}</span>
                  <span className={css.badge} data-tone={stage.tone}>{stage.stateLabel}</span>
                </header>
                <div className={css.stageBody}>
                  {stage.nodes.length === 0
                    ? <span className={css.stageEmpty}>等待上游节点</span>
                    : stage.nodes.map(node => (
                      <NodeCard key={node.id} node={node} onSelectNode={onSelectNode} />
                    ))}
                </div>
              </section>
            </Fragment>
          ))}
        </div>
      </div>
    </div>
  )
}

function OverviewLanes({ lanes, onSelectOrder }: {
  readonly lanes: readonly LaneView[]
  readonly onSelectOrder: (orderId: string) => void
}) {
  const stageLabels = Array.from(new Set(lanes.flatMap(lane => lane.stages.map(stage => stage.label))))
  const gridTemplateColumns = `minmax(132px, 1.6fr) repeat(${String(stageLabels.length)}, minmax(40px, 1fr)) 36px`
  return (
    <div className={`${css.flowContent} ${css.laneScroll}`}>
      {lanes.length === 0 ? <p className={css.emptyState}>没有匹配当前搜索条件的订单。</p> : null}
      {lanes.length > 0 ? (
        <div className={css.matrix}>
          <div className={css.matrixHead} style={{ gridTemplateColumns }} aria-hidden="true">
            <span>订单</span>
            {stageLabels.map(label => <span key={label}>{label}</span>)}
            <span>进度</span>
          </div>
          {lanes.map(lane => (
            <button
              key={lane.orderId}
              type="button"
              className={`${css.matrixRow}${lane.selected ? ` ${css.laneSelected}` : ''}`}
              style={{ gridTemplateColumns }}
              aria-pressed={lane.selected}
              title={lane.riskReason}
              onClick={() => { onSelectOrder(lane.orderId) }}
            >
              <span className={css.matrixOrder}>
                <span className={css.matrixOrderTop}>
                  <span className={css.laneCode}>{lane.code}</span>
                  <span className={css.badge} data-tone={lane.tone}>{lane.statusLabel}</span>
                </span>
                <span className={css.laneName}>{lane.name}</span>
              </span>
              {stageLabels.map((label) => {
                const stage = lane.stages.find(item => item.label === label)
                const current = label === lane.currentStage
                return stage === undefined
                  ? <span key={label} className={`${css.matrixCell} ${css.matrixCellEmpty}`} aria-hidden="true" />
                  : <span key={label} className={`${css.matrixCell}${current ? ` ${css.matrixCellCurrent}` : ''}`}
                    data-tone={stage.tone} title={`${lane.code} · ${label}`}>
                    <span className={css.laneStageDot} aria-hidden="true" />
                    <span className={css.matrixCellLabel}>{current ? '当前' : ''}</span>
                  </span>
              })}
              <span className={css.matrixProgress}>{lane.progressLabel}</span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  )
}

function ExceptionList({ exceptions, onSelectNode }: {
  readonly exceptions: readonly ExceptionView[]
  readonly onSelectNode: (nodeId: string) => void
}) {
  return (
    <div className={`${css.flowContent} ${css.laneScroll}`}>
      {exceptions.length === 0 ? <p className={css.emptyState}>当前没有异常链路节点。</p> : null}
      <div className={css.exceptionGrid}>
        {exceptions.map(item => (
          <button
            key={item.nodeId}
            type="button"
            className={`${css.exceptionCard}${item.selected ? ` ${css.nodeCardSelected}` : ''}`}
            aria-pressed={item.selected}
            onClick={() => { onSelectNode(item.nodeId) }}
          >
            <span className={css.nodeTop}>
              <span className={css.nodeGlyph} data-tone={item.tone} aria-hidden="true">{item.glyph}</span>
              <span className={css.exceptionTitle}>{item.orderCode} · {item.label}</span>
              <span className={css.badge} data-tone={item.tone}>{item.stateLabel}</span>
            </span>
            <span className={css.nodeDetail}>{item.detail}</span>
            <span className={css.exceptionMeta}>{item.kindLabel} · 责任人 {item.owner}</span>
          </button>
        ))}
      </div>
    </div>
  )
}

/** 渲染中央运营态势画布与节点状态图例。 */
export function FlowBoard({
  viewMode, flow, lanes, exceptions, onViewModeChange, onSelectOrder, onSelectNode,
}: FlowBoardProps) {
  return (
    <section className={`${css.card} ${css.flowBoard}`} aria-label="运营态势">
      <div className={css.flowHeader}>
        <div className={css.flowHeaderTitle}>
          <span className={css.cardTitle}>运营态势</span>
          <span className={css.cardHint}>
            {viewMode === 'current' ? '聚焦当前订单链路' : viewMode === 'overview' ? '全部订单泳道' : '仅展示阻塞与关注节点'}
          </span>
        </div>
        <ViewSwitch viewMode={viewMode} onViewModeChange={onViewModeChange} />
      </div>
      {viewMode === 'current' && flow !== undefined ? <CurrentFlow flow={flow} onSelectNode={onSelectNode} /> : null}
      {viewMode === 'current' && flow === undefined ? <p className={css.emptyState}>请选择一笔订单查看链路。</p> : null}
      {viewMode === 'overview' ? <OverviewLanes lanes={lanes} onSelectOrder={onSelectOrder} /> : null}
      {viewMode === 'exceptions' ? <ExceptionList exceptions={exceptions} onSelectNode={onSelectNode} /> : null}
      <footer className={css.legend}>
        <span className={css.legendItem}><span className={css.legendDot} data-tone="success" />正常 / 已完成</span>
        <span className={css.legendItem}><span className={css.legendDot} data-tone="info" />进行中</span>
        <span className={css.legendItem}><span className={css.legendDot} data-tone="warn" />关注</span>
        <span className={css.legendItem}><span className={css.legendDot} data-tone="danger" />阻塞 / 风险</span>
        <span className={css.legendItem}><span className={css.legendDot} data-tone="neutral" />待执行</span>
        <span className={css.legendHint}>演示场景 · 点击订单或节点联动右侧详情</span>
      </footer>
    </section>
  )
}
