/** 按控制结构递归分配泳道。返回每段的入口和出口，供相邻段连线。 */
import type { Control, OntologyNode } from './model.ts'
import type { DoclibT } from '../model.ts'

import type { Box, Point } from './graph-geometry.ts'
interface Segment { readonly start: Point; readonly end: Point; readonly right: number }


const lane = 210
const height = 60
const gap = 44
const point = (x: number, y: number) => ({ x, y })

/** 输出图形坐标与折线，判断的两条路径汇合后才连接后续步骤。 */
export function layoutFlow(control: Control, nodes: readonly OntologyNode[], t: DoclibT) {
  const boxes: Box[] = []
  const edges: Point[][] = []
  function connect(a: Point, b: Point) {
    const middle = (a.y + b.y) / 2
    edges.push(a.x === b.x ? [a, b] : [a, { x: a.x, y: middle }, { x: b.x, y: middle }, b])
  }
  function box(x: number, y: number, text: string, kind: string, target?: number): Segment {
    boxes.push({ x, y, text, kind, ...(target === undefined ? {} : { target }) })
    return { start: { x, y }, end: { x, y: y + height }, right: x + lane }
  }
  function sequence(parts: readonly Control[], x: number, y: number): Segment {
    let previous: Segment | undefined
    let right = x + lane
    for (const part of parts) {
      const step = draw(part, x, previous ? previous.end.y + gap : y)
      if (previous) connect(previous.end, step.start)
      previous = step
      right = Math.max(right, step.right)
    }
    return { start: { x, y }, end: previous?.end ?? { x, y }, right }
  }
  function condition(c: Control, x: number, y: number): Segment {
    const test = box(x, y, c.label, 'condition')
    const branch = (part: Control | undefined, bx: number, label: string) => {
      const tag = box(bx, test.end.y + gap, label, 'branch')
      connect(test.end, tag.start)
      if (!part) return tag
      const body = draw(part, bx, tag.end.y + gap)
      connect(tag.end, body.start)
      return body
    }
    const yes = branch(c.parts[0], x, t('doclib.owl.yes'))
    const no = branch(c.parts[1], yes.right, c.otherwise || t('doclib.owl.no'))
    const end = { x, y: Math.max(yes.end.y, no.end.y) + gap }
    // 合流线在两条路径下方转弯，避免穿过较长分支中的节点。
    for (const tail of [yes.end, no.end]) edges.push([
      point(tail.x, tail.y),
      point(tail.x, end.y - 10),
      point(x, end.y - 10),
      point(x, end.y),
    ])
    return { start: test.start, end, right: no.right }
  }
  function loop(c: Control, x: number, y: number): Segment {
    const pretest = c.kind === 'Repeat-While'
    const body = sequence(c.parts, x, pretest ? y + height + gap : y)
    const test = box(x, pretest ? y : body.end.y + gap, c.label, 'condition')
    const first = pretest ? test : body
    const last = pretest ? body : test
    connect(first.end, last.start)
    const back = box(body.right, test.start.y, t(pretest ? 'doclib.owl.repeatYes' : 'doclib.owl.repeatNo'), 'branch')
    // 前测循环从循环体返回判断；后测循环从判断返回循环体入口。
    const returnTo = first.start
    const rail = back.start.x + 102
    if (pretest) {
      edges.push([
        point(test.end.x, test.end.y),
        point(test.end.x, test.end.y + 12),
        point(back.end.x, test.end.y + 12),
        point(back.end.x, back.end.y),
      ])
      const exit = { x, y: body.end.y + gap }
      edges.push([
        point(back.end.x + 90, back.end.y - height / 2),
        point(back.end.x + 90 + 8, back.end.y - height / 2),
        point(back.end.x + 90 + 8, exit.y - 10),
        point(x, exit.y - 10),
        point(x, exit.y),
      ])
      edges.push([
        point(last.end.x, last.end.y),
        point(last.end.x, last.end.y + 10),
        point(rail, last.end.y + 10),
        point(rail, returnTo.y - 12),
        point(x, returnTo.y - 12),
        point(x, returnTo.y),
      ])
      return { start: first.start, end: exit, right: back.right }
    }
    edges.push([
      point(test.end.x, test.end.y),
      point(test.end.x, test.end.y + 12),
      point(back.end.x, test.end.y + 12),
      point(back.end.x, back.end.y),
    ])
    edges.push([
      point(back.start.x, back.start.y),
      point(back.start.x, returnTo.y - 12),
      point(x, returnTo.y - 12),
      point(x, returnTo.y),
    ])
    return { start: first.start, end: test.end, right: back.right }
  }
  function draw(c: Control, x: number, y: number): Segment {
    if (c.kind === 'Sequence') return sequence(c.parts, x, y)
    if (c.kind === 'If-Then-Else') return condition(c, x, y)
    if (c.kind.startsWith('Repeat-')) return loop(c, x, y)
    const text = c.target === undefined ? c.label || c.kind : nodes[c.target]?.label ?? c.kind
    return box(x, y, text, c.kind, c.target)
  }
  const start = box(105, 12, t('doclib.owl.input'), 'terminal')
  const body = draw(control, start.start.x, start.end.y + gap)
  const end = box(body.end.x, body.end.y + gap, t('doclib.owl.finish'), 'terminal')
  connect(start.end, body.start)
  connect(body.end, end.start)
  return { boxes, edges, width: body.right - lane / 2, height: end.end.y + 12 }
}
