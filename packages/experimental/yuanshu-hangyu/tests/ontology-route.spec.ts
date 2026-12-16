/** 本体流程路由读取验证：加载随包流程定义并跳过损坏或空文件。 */
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { readOntologyFlows } from '../src/ontology-route.ts'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

it('读取随包本体流程目录并包含采购业务链路节点与关系', () => {
  const flows = readOntologyFlows()
  expect(flows).toHaveLength(16)
  const purchase = flows.find((flow): flow is Record<string, unknown> =>
    isRecord(flow) && flow.title === '采购业务链路 - 主流程')
  expect(purchase).toBeDefined()
  expect(Array.isArray(purchase?.nodes)).toBe(true)
  expect(purchase?.nodes).toHaveLength(11)
  expect(Array.isArray(purchase?.relations)).toBe(true)
  expect((purchase?.relations as readonly unknown[]).length).toBeGreaterThan(0)
})

it('目录缺失或文件损坏时跳过并返回可读流程', async () => {
  const root = await mkdtemp(join(tmpdir(), 'hangyu-ontology-route-'))
  try {
    expect(readOntologyFlows(join(root, '缺失目录'))).toEqual([])
    await writeFile(join(root, 'broken.json'), '{broken')
    await writeFile(join(root, 'array.json'), '[]')
    await writeFile(join(root, 'valid.json'), JSON.stringify({ title: '采购流程', nodes: [], relations: [] }))
    const flows = readOntologyFlows(root)
    expect(flows).toHaveLength(1)
    expect(isRecord(flows[0]) && flows[0].title).toBe('采购流程')
  } finally { await rm(root, { recursive: true, force: true }) }
})
