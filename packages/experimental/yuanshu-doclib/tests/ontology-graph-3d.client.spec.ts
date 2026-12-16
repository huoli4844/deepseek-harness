/** 企业本体三维图谱布局与投影验证：确定性球面分布、旋转投影与透视缩放。 */
import { expect, it } from 'vitest'
import {
  layoutOntologyGraph3D, projectOntologyPoint, unprojectScreenDelta,
} from '../src/client/charts/ontology-graph-3d.ts'

const nodes = [
  { id: 0, category: 'process' as const, x: 0, y: 0 },
  { id: 1, category: 'object' as const, x: 100, y: 20 },
  { id: 2, category: 'state' as const, x: -80, y: -40 },
  { id: 3, category: 'process' as const, x: 30, y: 90 },
]

it('把二维节点映射到确定性的三维球面并保持坐标有限', () => {
  const first = layoutOntologyGraph3D(nodes)
  const second = layoutOntologyGraph3D(nodes)
  expect(first).toEqual(second)
  for (const node of nodes) {
    const point = first.get(node.id)
    expect(point).toBeDefined()
    expect(Math.abs(point?.x ?? 0)).toBeLessThanOrEqual(1.2)
    expect(Math.abs(point?.y ?? 0)).toBeLessThanOrEqual(1.2)
    expect(Math.abs(point?.z ?? 0)).toBeLessThanOrEqual(1.2)
  }
  expect(layoutOntologyGraph3D([]).size).toBe(0)
})

it('节点同时分布在球体内部与表层，而不是只有空心外壳', () => {
  const many = Array.from({ length: 120 }, (_, id) => ({
    id, category: 'object' as const, x: (id * 73) % 520, y: (id * 37) % 320,
  }))
  const radii = [...layoutOntologyGraph3D(many).values()].map(item => Math.hypot(item.x, item.y, item.z))
  expect(radii.filter(radius => radius < 0.5).length).toBeGreaterThan(15)
  expect(radii.filter(radius => radius > 0.8).length).toBeGreaterThan(15)
  expect(Math.max(...radii)).toBeLessThanOrEqual(1.01)
})

it('旋转改变屏幕投影，透视缩放随深度增大', () => {
  const layout = layoutOntologyGraph3D(nodes)
  const point = layout.get(1)!
  const front = projectOntologyPoint({ x: 0, y: 0, z: 0.8 }, { yaw: 0, pitch: 0, zoom: 1 }, 800, 600)
  const back = projectOntologyPoint({ x: 0, y: 0, z: -0.8 }, { yaw: 0, pitch: 0, zoom: 1 }, 800, 600)
  expect(front.scale).toBeGreaterThan(back.scale)
  expect(projectOntologyPoint(point, { yaw: 0, pitch: 0, zoom: 1 }, 800, 600).x)
    .not.toBeCloseTo(projectOntologyPoint(point, { yaw: 1.2, pitch: 0, zoom: 1 }, 800, 600).x)
  const zoomed = projectOntologyPoint(point, { yaw: 0, pitch: 0, zoom: 2 }, 800, 600)
  const normal = projectOntologyPoint(point, { yaw: 0, pitch: 0, zoom: 1 }, 800, 600)
  expect(Math.hypot(zoomed.x - 400, zoomed.y - 300)).toBeCloseTo(2 * Math.hypot(normal.x - 400, normal.y - 300), 5)
})

it('拖动节点的屏幕位移反投影后重新投影回原位移', () => {
  const view = { yaw: 1.1, pitch: 0.35, zoom: 1.4 }
  const base = { x: 0.2, y: -0.3, z: 0.8 }
  const width = 900
  const height = 600
  const start = projectOntologyPoint(base, view, width, height)
  const delta = unprojectScreenDelta(60, -24, start.z, view, width, height)
  const moved = projectOntologyPoint({
    x: base.x + delta.x, y: base.y + delta.y, z: base.z + delta.z,
  }, view, width, height)
  expect(moved.x - start.x).toBeCloseTo(60, 4)
  expect(moved.y - start.y).toBeCloseTo(-24, 4)
})
