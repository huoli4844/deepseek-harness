/** 企业工具回归：主会话绑定、目录分页与实时详情分片，禁止把查询当作写入确认。 */
import { expect, it, vi } from 'vitest'
import { field } from '../src/business-forms/model.ts'
import { registerEnterpriseReadTools } from '../src/plugins/yuanshu-enterprise-read/tools.ts'
vi.mock('@deepseek-ai/dsh-tools', () => ({ defineTool: (tool: unknown) => tool }))
function fixture() {
  let execute: (args: object, exec: object) => Promise<string> = async () => ''
  const session = { id: 'main', header: { origin: 'user' } }, lease = { session, credential: { tenant: '7' } }
  const ctx = { tools: { register: (tool: { execute: typeof execute }) => { execute = tool.execute; return () => { } } },
    effect: (fn: () => unknown) => fn(), on: () => () => { } }
  const forms = { require: () => lease, browser: vi.fn(() => lease) }
  const items = Array.from({ length: 45 }, (_, id) => ({ name: `table_${id}`, label: '测试业务' }))
  const source = { tables: vi.fn(async () => ({ items, total: items.length })),
    describe: vi.fn(async () => ({ schema: { columns: Array.from({ length: 500 }, (_, id) => ({ name: `column_${id}`, label: '字段'.repeat(40) })) } })),
    query: vi.fn(async () => ({ data: { has_more: true, rows: [] } })), read: vi.fn(async () => ({ dictionaries: {} })) }
  registerEnterpriseReadTools(ctx as never, forms as never, source as never)
  return { source, execute: (args: object, agent = { id: 'main', session }) => execute(args, { agent, signal: new AbortController().signal }) }
}
it('目录分页完整推进，实时详情可按偏移获取，不静默丢弃超长结构', async () => {
  const f = fixture()
  expect(JSON.parse(await f.execute({ mode: 'tables' }))).toMatchObject({ total: 45, matched: 45, next_offset: 40 })
  expect(JSON.parse(await f.execute({ mode: 'tables', offset: 40 }))).toMatchObject({ next_offset: null, items: [{ name: 'table_40', label: '测试业务' }, { name: 'table_41', label: '测试业务' },
    { name: 'table_42', label: '测试业务' }, { name: 'table_43', label: '测试业务' }, { name: 'table_44', label: '测试业务' }] })
  const first: unknown = JSON.parse(await f.execute({ mode: 'describe', table: 'table_0' }))
  expect(field(first, 'next_offset')).toBe(16000)
  const next: unknown = JSON.parse(await f.execute({ mode: 'describe', table: 'table_0', offset: field(first, 'next_offset') }))
  expect(field(next, 'offset')).toBe(16000)
})
it('拒绝子会话和非法表名，结构化请求只进入专用只读源', async () => {
  const f = fixture()
  await expect(f.execute({ mode: 'tables' }, { id: 'other', session: { id: 'other', header: { origin: 'subagent' } } })).rejects.toThrow('主会话')
  await expect(f.execute({ mode: 'describe', table: 'public.orders' })).rejects.toThrow('准确表名')
  await f.execute({ mode: 'query', query: { table: 'orders', limit: 1 } })
  expect(f.source.query).toHaveBeenCalledWith(expect.anything(), { table: 'orders', limit: 1 }, expect.anything(), 'zh')
})
