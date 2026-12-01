/** 类图以选中的类为中心，按父类、关联类、子类三个区域排列。 */
import type { Box, Diagram, Point } from './graph-geometry.ts'
import type { OntologyNode } from './model.ts'
import type { DoclibT } from '../model.ts'

/** 只连接 OWL 明确声明的资源，并按 IRI 对应的索引区分同名节点。 */
export function classLayout(nodes: readonly OntologyNode[], focus: number, t: DoclibT): Diagram {
  const links = nodes.flatMap((n, from) => (n.links ?? []).filter(l => from === focus || l.target === focus)
    .map(l => ({ ...l, from }))).filter(l => l.from !== l.target)
  const parents = new Set(links.filter(l => l.from === focus && l.predicate === 'subClassOf').map(l => l.target))
  const children = new Set(nodes[focus]?.children)
  const others = new Set(links.map(l => l.from === focus ? l.target : l.from).filter(id => !parents.has(id) && !children.has(id)))
  const boxes: Box[] = []
  const locations = new Map<number, Box>()
  const width = 220 * Math.min(4, Math.max(2, parents.size, children.size, others.size + 1))
  const row = (ids: readonly number[], y: number) => {
    ids.forEach((id, i) => {
      if (locations.has(id)) return
      const columns = Math.min(4, ids.length - Math.floor(i / 4) * 4)
      const x = width / 2 + (i % 4 - (columns - 1) / 2) * 220
      const b = { x, y: y + Math.floor(i / 4) * 120, text: nodes[id]?.label ?? '', kind: 'classCard', target: id }
      locations.set(id, b)
      boxes.push(b)
    })
    return y + Math.ceil(ids.length / 4) * 120
  }
  const middle = row([...parents], 14)
  const bottom = row([...others, focus], middle)
  const height = row([...children], bottom)
  const edges: Point[][] = []
  const dashed: number[] = []
  const captions: string[] = []
  for (const l of links) {
    const a = locations.get(l.from)
    const b = locations.get(l.target)
    if (!a || !b) continue
    const inherits = l.predicate === 'subClassOf'
    if (inherits) dashed.push(edges.length)
    const dy = b.y - a.y
    const dx = Math.sign(b.x - a.x)
    edges.push(dy === 0 ? [{ x: a.x + dx * 90, y: a.y + 30 }, { x: b.x - dx * 90, y: b.y + 30 }]
      : [{ x: a.x, y: a.y + (dy > 0 ? 60 : 0) }, { x: b.x, y: b.y + (dy > 0 ? 0 : 60) }])
    captions.push(inherits ? t('doclib.owl.inherits') : l.predicate === 'disjointWith' ? t('doclib.owl.disjoint') : l.predicate)
  }
  return { boxes, edges, dashed, captions, width, height: Math.max(90, height - 44) }
}
