/** 并行流程图以横向分派线连接各分支，虚线表示调度后继续。 */
import type { DoclibT } from '../model.ts'
import type { OntologyNode } from './model.ts'
import { ControlDiagram } from './ControlDiagram.tsx'
import { layoutSplit } from './split-layout.ts'
import { layoutFlow } from './flow-layout.ts'
import css from './ontology.module.css'

interface DetailProps {
  readonly node: OntologyNode
  readonly selected: number | undefined
  readonly current: number
  readonly nodes: readonly OntologyNode[]
  readonly select: (id: number) => void
  readonly t: DoclibT
}

/** 子流程按钮与左树共用同一选择动作。 */
export function ProcessDetail({ node, nodes, select, selected, current, t }: DetailProps) {
  if (node.kind === 'Class') return <ul className={css.details}>
    {node.relations.length === 0 && <li>{t('doclib.owl.noRelations')}</li>}
    {node.relations.map((relation, i) => <li key={i}>{relation}</li>)}</ul>
  const layout = node.kind === 'Split' ? layoutSplit(node, nodes, t)
    : node.control ? layoutFlow(node.control, nodes, t)
      : { boxes: [{ x: 100, y: 10, text: node.label, kind: 'Perform', target: current }], edges: [], width: 200, height: 80 }
  return <><ControlDiagram layout={layout} nodes={nodes} select={select} selected={selected} />
    {!node.control && <small>{t('doclib.owl.atomic')}</small>}</>
}
