/** 业务流程链路视图：岗位工作台展示各领域静态模板并处理节点悬停高亮；不读取业务数据。 */
import { Fragment } from 'react'
import {
  IconArchiveCheckOutlineRegular, IconArchiveOutlineRegular, IconCheckCircleOutlineRegular,
  IconChecklistOutlineRegular, IconChevronRightOutlineRegular, IconClockOutlineRegular,
  IconCompareSplitOutlineRegular, IconDatabaseOutlineRegular, IconEditOutlineRegular,
  IconFilesDiffOutlineRegular, IconFlatListOutlineRegular, IconInfoOutlineRegular,
  IconListPenOutlineRegular, IconSendOutlineRegular, IconWarningTriangleOutlineRegular,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { WorkbenchT } from '../work-methods/labels.ts'
import { ADMIN_TEMPLATE, DEV_TEMPLATE, FINANCE_TEMPLATE, MATERIALS_TEMPLATE, PROCUREMENT_TEMPLATE, QUALITY_TEMPLATE } from './procurement-chain-model.ts'
import type { ChainIcon, ChainNode, ChainText, FlowRow, FlowTemplate } from './procurement-chain-model.ts'
import css from './procurement-chain.module.css'

/** 图标呈现键到具体图标组件的映射。 */
const NODE_ICONS: Record<ChainIcon, typeof IconInfoOutlineRegular> = {
  inquiry: IconFlatListOutlineRegular,
  compare: IconCompareSplitOutlineRegular,
  order: IconListPenOutlineRegular,
  arrival: IconSendOutlineRegular,
  inspection: IconCheckCircleOutlineRegular,
  stock: IconDatabaseOutlineRegular,
  ledger: IconArchiveOutlineRegular,
  inbound: IconArchiveCheckOutlineRegular,
  plan: IconChecklistOutlineRegular,
  process: IconListPenOutlineRegular,
  nonconform: IconWarningTriangleOutlineRegular,
  qarchive: IconArchiveOutlineRegular,
  car: IconEditOutlineRegular,
  report: IconFilesDiffOutlineRegular,
}

function chainText(value: ChainText, t: WorkbenchT): string {
  return typeof value === 'string' ? t(value) : value.zh
}

/** 单张节点卡片：序号、图标、标题、单据类型与描述。 */
function NodeCard({ node, branch, t }: {
  readonly node: ChainNode
  readonly branch: boolean
  readonly t: WorkbenchT
}) {
  const Icon = NODE_ICONS[node.icon]
  return <div className={css.card} data-branch={branch} tabIndex={0} aria-label={chainText(node.title, t)}>
    <div className={css.cardTop}>
      <span>{node.step}</span>
      <IconInfoOutlineRegular size={12} />
    </div>
    <span className={css.cardIcon}><Icon size={18} /></span>
    <h3 className={css.cardTitle}>{chainText(node.title, t)}</h3>
    <span className={css.cardDoc}>{chainText(node.doc, t)}</span>
    <p className={css.cardDescription}>{chainText(node.description, t)}</p>
  </div>
}

/** 节点之间的顺序箭头。 */
function Arrow() {
  return <span className={css.link} aria-hidden="true"><IconChevronRightOutlineRegular size={14} /></span>
}

function FlowCards({ row, t }: { readonly row: FlowRow; readonly t: WorkbenchT }) {
  return <div className={css.groupBody}>
    <div className={css.row}>
      {row.nodes.map((node, index) => <Fragment key={`${node.step}-${node.icon}-${index}`}>
        {index > 0 && !row.description && <Arrow />}
        <NodeCard node={node} branch={row.branch === true} t={t} />
      </Fragment>)}
    </div>
    {row.relationships && <div className={css.relationships} aria-label="单据关联关系">
      {row.relationships.map((relationship, index) => <span key={index}>{relationship}</span>)}
    </div>}
  </div>
}

/** 渲染一张流程模板：顶部标题与节点计数、若干行链路（可带分组标题）、底部注脚。 */
export function FlowChainView({ template, t }: {
  readonly template: FlowTemplate
  readonly t: WorkbenchT
}) {
  const total = template.rows.reduce((sum, row) => sum + row.nodes.length, 0)
  return <section className={css.screen} data-dense={template === PROCUREMENT_TEMPLATE || template === QUALITY_TEMPLATE
    || template === MATERIALS_TEMPLATE || template === ADMIN_TEMPLATE || template === FINANCE_TEMPLATE
    || template === DEV_TEMPLATE}
  aria-label={t(template.title)}>
    <div className={css.topbar}>
      <div>
        <h1 className={css.title}>{t(template.title)}</h1>
        <p className={css.subtitle}>{chainText(template.subtitle, t)}</p>
      </div>
      <div className={css.meta}>
        <span className={css.nodeCount}>{t('procurementChain.nodeCount', { count: String(total) })}</span>
      </div>
    </div>
    {template.rows.map((row, rowIndex) => {
      const heading = row.label !== undefined && (row.branch === true
        ? <div className={css.branchHead}><IconInfoOutlineRegular size={14} />{chainText(row.label, t)}</div>
        : <div className={css.rowHead}><IconInfoOutlineRegular size={14} />{chainText(row.label, t)}</div>)
      return row.description
        ? <div className={css.groupRow} key={rowIndex}>
          <div className={css.groupIntro}>{heading}<p className={css.rowDescription}>{row.description}</p></div>
          <FlowCards row={row} t={t} />
        </div>
        : <Fragment key={rowIndex}>{heading}<FlowCards row={row} t={t} /></Fragment>
    })}
    <div className={css.footer}>
      <span><IconInfoOutlineRegular size={12} />{t('procurementChain.arrowNote')}</span>
      <span><IconClockOutlineRegular size={12} />{t('procurementChain.startNote')}</span>
    </div>
  </section>
}

/** 采购业务链路模板视图。 */
export function ProcurementChain({ t }: { readonly t: WorkbenchT }) {
  return <FlowChainView template={PROCUREMENT_TEMPLATE} t={t} />
}
