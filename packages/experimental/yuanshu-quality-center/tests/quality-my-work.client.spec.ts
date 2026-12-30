/** 质量待办贡献测试：仅提交当前员工负责或检验的质量事项，受限时不输出伪造事项，跳转目标为质量工作台。 */
import { expect, it } from 'vitest'
import { createQualityMyWorkContribution } from '../src/client/modules/quality-center/quality-my-work.ts'
import { createQualityMyWorkSource } from '../src/client/modules/quality-center/quality-my-work-source.ts'
import type { QualitySnapshot } from '../src/client/modules/quality-center/model.ts'

const empty: QualitySnapshot = {
  inspections: { state: 'ready', rows: [] },
  'ncm-orders': { state: 'ready', rows: [] },
  'quality-exceptions': { state: 'ready', rows: [] },
  'inspection-plans': { state: 'ready', rows: [] },
  arrivals: { state: 'ready', rows: [] },
  identity: { state: 'ready', userId: 7 },
}
const personal: QualitySnapshot = {
  ...empty,
  inspections: { state: 'ready', rows: [
    { id: 101, code: 'INSP-ME', inspector_user_id: 7, status: 'pending', conclusion: 'pending' },
    { id: 102, code: 'INSP-OTHER', inspector_user_id: 8, status: 'pending', conclusion: 'pending' },
  ] },
  'ncm-orders': { state: 'ready', rows: [
    { id: 201, code: 'NCM-MINE', handler_user_id: 7, status: 'open', deadline: '2099-01-01T00:00:00Z' },
  ] },
}

it('只提交当前员工的质量待办，并指向质量工作台', async () => {
  const source = createQualityMyWorkContribution(async () => personal)
  expect(source.panelId).toBe('yuanshu-quality-center')
  expect(source.openLabel).toBe('打开质量工作台')
  const result = await source.load(new AbortController().signal)
  expect(result.state).toBe('ready')
  const titles = result.items.map(item => item.title)
  expect(titles).toContain('INSP-ME')
  expect(titles).toContain('NCM-MINE')
  expect(titles).not.toContain('INSP-OTHER')
  expect(result.summary).toContain('2 项')
})

it('员工身份受限时返回受限状态且不输出待办', async () => {
  const source = createQualityMyWorkContribution(async (): Promise<QualitySnapshot> =>
    ({ ...personal, identity: { state: 'denied' } }))
  const result = await source.load(new AbortController().signal)
  expect(result.state).toBe('denied')
  expect(result.items).toEqual([])
  expect(result.deniedText).toContain('个人质量待办暂不可用')
})

it('轻量数据源只读取个人待办相关资源，不加载字典与其他资源', async () => {
  const requested: string[] = []
  const source = createQualityMyWorkSource(async (resource) => {
    requested.push(resource)
    return { items: [], total: 0 }
  }, async () => 7)
  const snapshot = await source(new AbortController().signal)
  expect(requested.sort()).toEqual(['inspections', 'ncm-orders', 'quality-exceptions'])
  expect(snapshot.identity).toEqual({ state: 'ready', userId: 7 })
  expect(snapshot.arrivals).toEqual({ state: 'ready', rows: [] })
  expect(snapshot.dictionaries).toBeUndefined()
})
