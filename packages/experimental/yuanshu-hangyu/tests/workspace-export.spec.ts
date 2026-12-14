/** 导出实际界面资料并核对关系、独立场景和输入保护；不依赖数据库。 */
import { execFileSync } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { createHash } from 'node:crypto'
import { expect, it } from 'vitest'

function object(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Error('预期对象')
  return Object.fromEntries(Object.entries(value))
}
function records(value: unknown): Record<string, unknown>[] {
  if (!Array.isArray(value)) throw new Error('预期数组')
  return value.map(object)
}

it('导出界面事实及成本资料且重复导出不会覆盖用户输入', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'hangyu-workspace-'))
  const script = resolve('packages/experimental/yuanshu-hangyu/scripts/export-workspace-data.mjs')
  const run = () => execFileSync(process.execPath, [script, directory], { env: { ...process.env, NODE_OPTIONS: '' } })
  const read = async (name: string) => object(JSON.parse(await readFile(join(directory, name), 'utf8')))
  try {
    run()
    const manifest = await read('manifest.json')
    const catalog = await read('indexes/files.json')
    expect(records(catalog.files).map(file => file.path)).toEqual(records(manifest.files).map(file => file.path))
    expect(await readFile(join(directory, '检索入口.md'), 'utf8')).toContain('data/equipment-tasks.json')
    const locations = (await readFile(join(directory, 'indexes/records.jsonl'), 'utf8')).trim().split('\n')
      .map(line => object(JSON.parse(line)))
    const location = locations.find(row => row.id === 'HY-025' && row.file === 'data/orders.json')
    expect(location).toMatchObject({ line: 2, pointer: '/records/0', scenario: 'brain-four-factories-2026-12-07' })
    for (const file of records(catalog.files)) {
      if (typeof file.path !== 'string') throw new Error('索引路径缺失')
      expect(createHash('sha256').update(await readFile(join(directory, file.path))).digest('hex')).toBe(file.sha256)
      expect(file.description).toBeTruthy()
    }
    for (const row of locations) {
      if (typeof row.file !== 'string' || typeof row.line !== 'number' || typeof row.pointer !== 'string') throw new Error('记录定位缺失')
      const text = await readFile(join(directory, row.file), 'utf8')
      const rootRecord = object(JSON.parse(text)).records
      let record: unknown = rootRecord
      for (const key of row.pointer.slice('/records/'.length).split('/')) {
        const decoded = key.replaceAll('~1', '/').replaceAll('~0', '~')
        record = Array.isArray(record) ? record[Number(decoded)] : object(record)[decoded]
      }
      expect(object(record).id).toBe(row.id)
      expect(text.split('\n')[row.line - 1]).toContain(JSON.stringify(record))
    }
    expect(manifest.counts).toMatchObject({ factories: 4, orders: 4, workOrders: 7, equipment: 24, agents: 6, legacyCostOrders: 14 })
    for (const file of records(manifest.files)) {
      if (typeof file.path !== 'string' || typeof file.records !== 'number') throw new Error('清单字段缺失')
      const bytes = await readFile(join(directory, file.path))
      expect(createHash('sha256').update(bytes).digest('hex')).toBe(file.sha256)
      expect(object(JSON.parse(bytes.toString())).records).toHaveLength(file.records)
    }
    const orders = records((await read('data/orders.json')).records)
    const workOrders = records((await read('data/workOrders.json')).records)
    const machines = records((await read('data/equipment-machines.json')).records)
    const people = records((await read('data/people.json')).records)
    for (const order of workOrders) {
      expect(orders.some(row => row.id === order.orderId)).toBe(true)
      expect(machines.some(row => row.id === order.equipmentId)).toBe(true)
      expect(people.some(row => row.id === order.personId)).toBe(true)
    }
    expect(object((await read('data/dispatch-sim_events.json')).metadata).scenario).toBe('dispatch-independent')
    expect(object((await read('data/legacy-cost-orders.json')).metadata).scenario).toBe('legacy-cost-two-plants-independent')
    expect(await read('inputs/新订单模板.json')).toMatchObject({ quantity: null, unitPriceCny: null })
    expect(await readFile(join(directory, '数据字典与关联.md'), 'utf8')).toContain('没有完整已签合同台账')
    await writeFile(join(directory, 'inputs/新订单模板.json'), '{"quantity":123}')
    run()
    expect(await read('inputs/新订单模板.json')).toEqual({ quantity: 123 })
  } finally { await rm(directory, { recursive: true, force: true }) }
})
