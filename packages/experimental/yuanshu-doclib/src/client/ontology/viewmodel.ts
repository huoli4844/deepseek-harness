/** 将有向图投影为可展开的树，同时保留共享节点的不同进入路径。 */
import type { OntologyNode } from './model.ts'

/** 补入无根环的代表节点，确保每个资源都可访问。 */
export function rootsOf(nodes: readonly OntologyNode[]): number[] {
  const children = new Set(nodes.flatMap(n => n.children))
  const roots = nodes.flatMap((_, id) => children.has(id) ? [] : [id])
  const seen = new Set<number>()
  function visit(id: number) {
    if (seen.has(id)) return
    seen.add(id)
    nodes[id]?.children.forEach(visit)
  }
  roots.forEach(visit)
  nodes.forEach((_, id) => {
    if (!seen.has(id)) { roots.push(id); visit(id) }
  })
  return roots
}

/** 找到示例流程的真实父链，其他文件回落到首个根节点。 */
export function initialPath(nodes: readonly OntologyNode[], roots: readonly number[], example: boolean): number[] {
  const target = example ? nodes.findIndex(n => n.label.startsWith('S4 ')) : -1
  return pathTo(nodes, roots, target)
}

/** 按资源编号定位左树路径，区分同名的多个类。 */
export function pathTo(nodes: readonly OntologyNode[], roots: readonly number[], target: number): number[] {
  if (target >= 0) {
    const queue = roots.map(id => [id])
    const seen = new Set<number>()
    for (const path of queue) {
      const id = path.at(-1)
      if (id === undefined) continue
      if (id === target) return path
      if (seen.has(id)) continue
      seen.add(id)
      for (const child of nodes[id]?.children ?? []) queue.push([...path, child])
    }
  }
  return roots.slice(0, 1)
}
