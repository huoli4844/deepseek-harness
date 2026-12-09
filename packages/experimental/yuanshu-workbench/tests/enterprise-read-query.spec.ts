/** 企业查询契约与精度：真实结构校验、防身份覆盖与注入、分页语义不变。 */
import { expect, it } from 'vitest'
import { validateEnterpriseQuery } from '../src/plugins/yuanshu-enterprise-read/query.ts'
import { parseEnterpriseJson } from '../src/plugins/yuanshu-enterprise-read/json.ts'
import { enterpriseRead, ENTERPRISE_BASE, ENTERPRISE_QUERY } from '../src/business-forms/enterprise-read-policy.ts'
const metadata = { schema: { columns: ['id', 'status', 'amount', 'deleted_at'].map(name => ({ name })) } }
it('精确保留大主键、金额与科学计数原文，字符串内容不受扫描影响', () => {
  expect(parseEnterpriseJson('{"id":9007199254740993,"amount":12.3400,"n":2,"text":"10.2\\\"a","exp":1e20}'))
    .toEqual({ id: '9007199254740993', amount: '12.3400', n: 2, text: '10.2"a', exp: '1e20' })
})
it('仅八项正式入口采用企业读取规则，其他命名空间写入保持原规则', () => {
  expect(enterpriseRead(ENTERPRISE_QUERY, 'POST')).toBe(true)
  expect(enterpriseRead(ENTERPRISE_BASE + '/business-flows/{key}')).toBe(true)
  for (const path of ['/api/v1/apps/shaoshi/business-flows', ENTERPRISE_BASE + '/daily-reports', ENTERPRISE_QUERY + '/extra']) {
    expect(enterpriseRead(path, 'POST')).toBe(false)
    expect(enterpriseRead(path)).toBe(false)
  }
})
it('支持结构化筛选和服务端聚合，默认页大小可用，不能混入明细或SQL', () => {
  expect(validateEnterpriseQuery({ table: 'orders', group_by: ['status'],
    aggregates: [{ function: 'count', column: '*', alias: 'orders' }],
    order_by: [{ column: 'orders', direction: 'desc' }], filters: [{ column: 'deleted_at', op: 'is_null' }] }, metadata))
    .toMatchObject({ limit: 200, offset: 0 })
  for (const extra of [{ schema: 'public' }, { tenant_id: 3 }, { sql: 'select *' }, { columns: ['unknown'] },
    { columns: ['id', 'id'] }, { columns: ['*'] }, { columns: ['sum(amount)'] }, { limit: 1001 }, { offset: -1 },
    { aggregates: [{ function: 'sum', column: '*', alias: 'x' }] },
    { columns: ['id'], group_by: ['status'] }]) expect(() => validateEnterpriseQuery({ table: 'orders', ...extra }, metadata)).toThrow()
})
it('每种条件值按正式操作符校验，不接受伪造数组、空值和不安全主键数字', () => {
  for (const condition of [{ op: 'eq', value: null }, { op: 'in', value: 1 }, { op: 'eq', value: [1] },
    { op: 'is_null', value: 1 }, { op: 'ilike', value: 1 }, { op: 'eq', value: 9007199254740992 }]) {
    expect(() => validateEnterpriseQuery({ table: 'orders', filters: [{ column: 'id', ...condition }] }, metadata)).toThrow()
  }
  expect(validateEnterpriseQuery({ table: 'orders', filters: [{ column: 'id', op: 'eq', value: '9007199254740993' }] }, metadata)).toBeTruthy()
})
it('企业只读POST不会被Swagger错误的create标记识别为新增表单', async () => {
  const { parseCreatePreviews, parseDynamicCreates } = await import('../src/plugins/yuanshu-equipment-intake/dynamic-catalog.ts')
  const { parseSwaggerCreates } = await import('../src/plugins/yuanshu-equipment-intake/swagger-create-catalog.ts')
  const doc = { paths: { [ENTERPRISE_QUERY]: { post: { operationId: 'query', summary: '创建查询',
    'x-a2ui': { action: 'create', render: 'form' },
    'x-yuanshu-workbench-create': { version: 1, title: '查询', aliases: ['查询'], permission: 'query:create', receipt_field: 'id' },
    requestBody: { content: { 'application/json': { schema: { type: 'object', properties: { table: { type: 'string' } } } } } },
  } } } }
  expect(parseCreatePreviews(doc)).toEqual([])
  expect(parseDynamicCreates(doc)).toEqual([])
  expect(parseSwaggerCreates(doc)).toEqual([])
})
it('服务动作发现将正式只读POST标为read，不暴露成新增或待补权限的动作', async () => {
  const { createSwaggerLookup } = await import('../src/plugins/yuanshu-equipment-intake/swagger-create-catalog.ts')
  const { vi } = await import('vitest')
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ paths: { [ENTERPRISE_QUERY]: { post: {
    operationId: 'enterpriseQuery', summary: '企业查询', 'x-a2ui': { action: 'create', render: 'form' },
  } } } })))
  try {
    const lookup = createSwaggerLookup('https://catalog.test', new AbortController().signal)
    expect(await lookup.operation('enterpriseQuery')).toMatchObject({ method: 'POST', action: 'read', render: 'table' })
    expect(await lookup.dynamicOperation('enterpriseQuery')).toBeUndefined()
  } finally { vi.unstubAllGlobals() }
})
it('目录刷新后采用后台修正的只读展示与执行动作，不用旧的表格兼容值覆盖JSON详情', async () => {
  const { createSwaggerLookup } = await import('../src/plugins/yuanshu-equipment-intake/swagger-create-catalog.ts')
  const { vi } = await import('vitest')
  const detail = ENTERPRISE_BASE + '/business-flows/{key}'
  const request = vi.fn().mockResolvedValueOnce(Response.json({ paths: { [detail]: { get: {
    operationId: 'flowDetail', 'x-a2ui': { action: 'read', render: 'table' },
  } } } })).mockResolvedValueOnce(Response.json({ paths: {
    [detail]: { get: { operationId: 'flowDetail', 'x-a2ui': { action: 'read', render: 'json' } } },
    [ENTERPRISE_QUERY]: { post: { operationId: 'query', 'x-a2ui': { action: 'read', render: 'table' } } },
    [ENTERPRISE_BASE + '/weekly-reports/submit']: { post: {
      operationId: 'submitWeekly', 'x-a2ui': { action: 'execute', render: 'form' },
    } },
  } }))
  vi.stubGlobal('fetch', request)
  try {
    const lookup = createSwaggerLookup('https://refresh.test', new AbortController().signal)
    expect(await lookup.operation('flowDetail')).toMatchObject({ render: 'table' })
    await lookup.refresh()
    expect(await lookup.operation('flowDetail')).toMatchObject({ action: 'read', render: 'json' })
    expect(await lookup.operation('query')).toMatchObject({ action: 'read', render: 'table' })
    expect(await lookup.operation('submitWeekly')).toMatchObject({ action: 'execute' })
    expect(await lookup.findCreate('submitWeekly')).toEqual({ state: 'unknown' })
  } finally { vi.unstubAllGlobals() }
})
