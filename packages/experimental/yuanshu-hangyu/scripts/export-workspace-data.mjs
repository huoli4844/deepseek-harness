/** 导出界面事实与成本参考资料；只读取随包数据文件，不访问数据库或线上服务。 */
import { readFile, writeFile, mkdir, copyFile } from 'node:fs/promises'
import { resolve, dirname, relative, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'
import vm from 'node:vm'
import { buildWorkspaceIndex } from './workspace-index.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const output = resolve(process.argv[2] ?? join(root, 'workspace-data'))
const brain = join(root, 'demo/brain')
const sources = [
  'brain-operating-data.js', 'brain-executive-data.js', 'brain-manufacturing-data.js',
  'brain-equipment-data.js', 'brain-agents-data.js', 'brain-attention-data.js',
  'brain-order-preview-data.js', 'brain-sync-data.js', 'brain-prototype-data.js',
]
const context = vm.createContext({ window: {}, Intl, Date, Set })
const hashes = []
const files = []
await mkdir(join(output, 'data'), { recursive: true })
await mkdir(join(output, 'sources'), { recursive: true })

async function runSource(path) {
  const text = await readFile(path, 'utf8')
  vm.runInContext(text, context, { timeout: 2000, filename: path })
  hashes.push({ path: relative(root, path), sha256: createHash('sha256').update(text).digest('hex') })
  await copyFile(path, join(output, 'sources', path.split('/').at(-1)))
}

// 每条记录独立成行，避免大型快照挤占模型上下文；按业务域选择性读取。
async function save(name, data, scenario) {
  const path = `data/${name}.json`
  const records = Array.isArray(data) ? data : [data]
  const header = JSON.stringify({ scenario, recordCount: records.length })
  const body = '{"metadata":' + header + ',"records":[\n'
    + records.map(record => JSON.stringify(record)).join(',\n') + '\n]}\n'
  await writeFile(join(output, path), body)
  files.push({ path, scenario, records: records.length, sha256: createHash('sha256').update(body).digest('hex') })
}

for (const name of sources) await runSource(join(brain, name))
const data = context.window.HangyuOperating
const primary = 'brain-four-factories-2026-12-07'
for (const key of ['annual', 'factories', 'orders', 'workOrders', 'equipment', 'people', 'cases']) {
  await save(key, data[key], primary)
}
for (const key of ['plants', 'decisions']) await save(`executive-${key}`, data.executive[key], primary)
await save('executive-metadata', { ...data.executive, plants: undefined, decisions: undefined }, primary)
await save('factory-profiles', Object.entries(data.manufacturing.profiles).map(([factoryId, profile]) => ({ factoryId, ...profile })), primary)
await save('cross-factory-transfers', data.manufacturing.transfers, primary)
for (const key of ['machines', 'tasks', 'maintenance']) await save(`equipment-${key}`, data.equipmentDesk[key], primary)
for (const [key, value] of Object.entries(data.agentDesk)) await save(`agent-${key}`, value, primary)
await save('business-personal-events', context.window.HangyuAttentionData.events, primary)
await save('order-cost-templates', context.window.HangyuOrderPreview.templates, 'cost-reference-parameters')
await save('synchronization', context.window.HangyuSync, primary)
await save('legacy-spatial-scenario', context.window.HangyuBrainDemo, 'legacy-spatial-independent')

// 调度画布内的独立流程也是可见事实，保留原编号，不自动映射到四厂订单。
const html = await readFile(join(brain, 'index.html'), 'utf8')
for (const name of ['CONNS', 'SIM_EVENTS', 'AMBIENT', 'AI_SEED']) {
  const match = html.match(new RegExp('  var ' + name + ' = (\\[[\\s\\S]*?\\n  \\]);'))
  if (!match) throw new Error(`调度数据未定位：${name}`)
  const value = vm.runInNewContext(`(${match[1]})`, {}, { timeout: 1000 })
  await save(`dispatch-${name.toLowerCase()}`, value, 'dispatch-independent')
}
hashes.push({ path: 'demo/brain/index.html', sha256: createHash('sha256').update(html).digest('hex') })
await runSource(join(root, 'demo/cost/cost-engine.js'))
const cost = context.COST ?? context.window.COST
for (const key of ['REGION', 'PLANTS', 'CUSTOMERS', 'PRODUCTS', 'MATERIALS', 'STAGES', 'ITEMS', 'STEPS',
  'GLOBAL', 'REGIONAL', 'PLANT_SPECIFIC', 'REGIONS', 'PARAMS', 'ORDERS', 'SCENARIOS']) {
  await save(`legacy-cost-${key.toLowerCase()}`, cost[key], 'legacy-cost-two-plants-independent')
}
for (const name of ['brain-order-preview-model.js', 'brain-order-preview-view.js']) {
  const text = await readFile(join(brain, name), 'utf8')
  hashes.push({ path: `demo/brain/${name}`, sha256: createHash('sha256').update(text).digest('hex') })
  await copyFile(join(brain, name), join(output, 'sources', name))
}
const counts = { factories: data.factories.length, orders: data.orders.length, workOrders: data.workOrders.length,
  people: data.people.length, equipment: data.equipmentDesk.machines.length, schedules: data.equipmentDesk.tasks.length,
  maintenance: data.equipmentDesk.maintenance.length, agents: data.agentDesk.agents.length,
  events: context.window.HangyuAttentionData.events.length, legacyCostOrders: cost.ORDERS.length }
await writeFile(join(output, 'manifest.json'), JSON.stringify({ formatVersion: 1, kind: 'prototype-snapshot',
  asOf: data.asOf, timezone: 'Asia/Shanghai', primaryScenario: primary, counts, sources: hashes, files }, null, 2) + '\n')
for (const name of ['README.md', 'AGENTS.md', '成本归集与核算口径.md', '数据字典与关联.md']) {
  await copyFile(join(root, 'scripts/workspace-templates', name), join(output, name))
}
await mkdir(join(output, 'inputs'), { recursive: true })
await mkdir(join(output, 'results'), { recursive: true })
async function writeInput(name, text) {
  try { await writeFile(join(output, 'inputs', name), text, { flag: 'wx' }) }
  catch (error) { if (error.code !== 'EEXIST') throw error }
}
await writeInput('新订单模板.json', JSON.stringify({ orderId: null, productId: null, customerId: null,
  quantity: null, unitPriceCny: null, deliveryDate: null, earliestStart: null, factories: [], priority: null,
  processRoute: [], materialReadyAt: null, qualityRequirements: [], assumptions: [] }, null, 2) + '\n')
await writeInput('项目成本归集模板.csv', '\uFEFF场景,项目编号,订单编号,工单编号,工厂编号,设备编号,人员编号,业务日期,成本类别,凭证编号,数量,单位,单价元,金额元,已发生或预计,分摊依据,来源文件,备注\n')
await buildWorkspaceIndex(output)
console.log(JSON.stringify({ output, counts, files: files.length }, null, 2))
