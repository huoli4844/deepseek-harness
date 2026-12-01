/** 横向并行调度使用独立节点和连接点，使调度条、步骤与各结束点均可移动。 */
import type { DoclibT } from '../model.ts'
import type { OntologyNode } from './model.ts'
import type { Box, Diagram, Point } from './graph-geometry.ts'

export function layoutSplit(node: OntologyNode, nodes: readonly OntologyNode[], t: DoclibT): Diagram {
  const branches: (number | null)[] = [...node.children]
  const middle = Math.floor((branches.length + 1) / 2)
  branches.splice(middle, 0, null)
  const x = (i: number) => 90 + i * 175
  const center = x(middle)
  const bar = (x(0) + x(branches.length - 1)) / 2
  const boxes: Box[] = [
    { x: center, y: 12, width: 100, height: 30, text: t('doclib.owl.input'), kind: 'terminal' },
    { x: bar, y: 90, width: x(branches.length - 1) - x(0) + 30, height: 28, text: t('doclib.owl.split'), kind: 'dispatch' },
  ]
  const edges: Point[][] = [[{ x: center, y: 42 }, { x: center, y: 90 }]]
  branches.forEach((id, index) => {
    const cx = x(index)
    const continuation = id === null
    const h = continuation ? 30 : 60
    const end = continuation ? 338 : 282
    boxes.push({ x: cx, y: 168, width: continuation ? 100 : 160, height: h, kind: continuation ? 'continuation' : 'Perform',
      text: id === null ? t('doclib.owl.continue') : nodes[id]?.label ?? '', ...(id === null ? {} : { target: id }) })
    boxes.push({ x: cx, y: end, width: 19, height: 19, kind: 'end', text: t('doclib.owl.finish') })
    edges.push([{ x: cx, y: 118 }, { x: cx, y: 168 }], [{ x: cx, y: 168 + h }, { x: cx, y: end }])
  })
  return { boxes, edges, dashed: [1 + 2 * middle, 2 + 2 * middle], width: x(branches.length - 1) + 90, height: 370 }
}
