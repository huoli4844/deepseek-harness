/** 物资待办贡献测试：仅提交当前员工的到货与盘点事项，受限时不输出伪造事项，跳转目标为物资工作台。 */
import { expect, it } from 'vitest'
import type { PersonalAccess } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { createMaterialMyWorkContribution } from '../src/client/modules/material-center/material-my-work.ts'
import { createMaterialMyWorkSource } from '../src/client/modules/material-center/material-my-work-source.ts'
import type { MaterialSnapshot } from '../src/client/modules/material-center/model.ts'

const access: PersonalAccess = { state: 'ready', userId: 7, permissions: [] }
const snapshot: MaterialSnapshot = {
  materials: { state: 'ready', rows: [{ id: 1, code: 'MAT-1', name: '物料甲', unit: '件', status: 1 }] },
  'material-categories': { state: 'ready', rows: [] },
  inventory: { state: 'ready', rows: [] },
  arrivals: { state: 'ready', rows: [
    { id: 21, material_id: 1, material_name: '物料甲', arrived_qty: 10, arrived_date: '2099-01-01', received_by: 7, received_at: '' },
    { id: 22, material_id: 1, material_name: '他人到货', arrived_qty: 3, arrived_date: '2099-01-01', received_by: 8, received_at: '' },
  ] },
  'stock-checks': { state: 'ready', rows: [
    { id: 31, code: 'PD-1', warehouse: '一仓', planned_date: '2099-01-02', status: 'in_progress', check_leader_id: 7 },
  ] },
}

it('只提交当前员工的物资待办，并指向物资工作台', async () => {
  const source = createMaterialMyWorkContribution(async () => snapshot, async () => access)
  expect(source.panelId).toBe('yuanshu-material-center')
  expect(source.openLabel).toBe('打开物资工作台')
  const result = await source.load(new AbortController().signal)
  expect(result.state).toBe('ready')
  const titles = result.items.map(item => item.title)
  expect(titles.some(title => title.includes('到货 #21'))).toBe(true)
  expect(titles).toContain('PD-1')
  expect(titles.some(title => title.includes('到货 #22'))).toBe(false)
  expect(result.summary).toContain('2 项')
})

it('员工权限受限时返回受限状态且不输出待办', async () => {
  const source = createMaterialMyWorkContribution(async () => snapshot, async () => ({ state: 'denied' }))
  const result = await source.load(new AbortController().signal)
  expect(result.state).toBe('denied')
  expect(result.items).toEqual([])
  expect(result.deniedText).toContain('个人物资待办暂不可用')
})

it('轻量数据源只读取到货与盘点资源，不加载物料档案与库存', async () => {
  const requested: string[] = []
  const source = createMaterialMyWorkSource(async (resource) => {
    requested.push(resource)
    return { items: [], total: 0 }
  })
  const snapshot = await source(new AbortController().signal)
  expect(requested.sort()).toEqual(['arrivals', 'stock-checks'])
  expect(snapshot.materials).toEqual({ state: 'ready', rows: [] })
  expect(snapshot.inventory).toEqual({ state: 'ready', rows: [] })
})
