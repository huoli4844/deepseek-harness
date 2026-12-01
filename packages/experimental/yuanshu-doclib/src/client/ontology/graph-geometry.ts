/** 布局坐标均以节点上边缘的中心为原点。连线保留端点与折点。 */
export interface Point { readonly x: number; readonly y: number }
export interface Box extends Point {
  readonly text: string
  readonly kind: string
  readonly target?: number
  readonly width?: number
  readonly height?: number
}
export interface Diagram {
  readonly captions?: readonly string[]
  readonly dashed?: readonly number[]
  readonly boxes: readonly Box[]
  readonly edges: readonly (readonly Point[])[]
  readonly width: number
  readonly height: number
}

/** 把连线起止锚点绑定到原始节点轮廓，拖动后按同一偏移量实时重绘。 */
export function positionGraph(graph: Diagram, offsets: ReadonlyMap<number, Point>) {
  function anchor(p: Point): Point {
    for (const [i, delta] of offsets) {
      const b = graph.boxes[i]
      if (!b) continue
      const half = (b.width ?? 180) / 2
      const h = b.height ?? 60
      const onFace = (p.y === b.y || p.y === b.y + h) && Math.abs(p.x - b.x) <= half
      const onSide = Math.abs(p.x - b.x) === half && p.y >= b.y && p.y <= b.y + h
      if (onFace || onSide) return { x: p.x + delta.x, y: p.y + delta.y }
    }
    return p
  }
  const boxes = graph.boxes.map((b, i) => ({ ...b, x: b.x + (offsets.get(i)?.x ?? 0), y: b.y + (offsets.get(i)?.y ?? 0) }))
  const captions = graph.edges.map((edge, i) => {
    const a = anchor(edge[0] ?? { x: 0, y: 0 })
    const b = anchor(edge.at(-1) ?? a)
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, text: graph.captions?.[i] }
  })
  const paths = graph.edges.map((points) => {
    const original = points.filter((p, i) => i === 0 || p.x !== points[i - 1]?.x || p.y !== points[i - 1]?.y)
    return original.map((p, i) => {
      const q = i === 0 || i === original.length - 1 ? anchor(p) : p
      return `${i ? 'L' : 'M'} ${q.x} ${q.y}`
    }).join(' ')
  })
  return { boxes, paths, captions, width: Math.max(graph.width, ...boxes.map(b => b.x + (b.width ?? 180) / 2 + 8)),
    height: Math.max(graph.height, ...boxes.map(b => b.y + (b.height ?? 60) + 8)) }
}
