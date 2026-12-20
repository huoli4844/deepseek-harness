/** 工具实际注册入口验证：缺省 ID 能预填，非法卡片不能留下待确认草稿或回报成功。 */
import { expect, it, vi } from 'vitest'
import { PersonalPageDrafts } from '../src/personal-page-drafts.ts'
vi.mock('@deepseek-ai/dsh-tools', () => ({ defineTool: (tool: unknown) => tool }))
it('对话传入不含ID的分类卡，待复核数据带宿主生成ID', async () => {
  let execute: (args: object, exec: object) => Promise<string> = async () => ''
  let schema: object | undefined
  const ctx = { tools: { register: (tool: { execute: typeof execute; parameters: object }) => {
    execute = tool.execute; schema = tool.parameters; return () => { }
  } }, effect: (fn: () => unknown) => fn(), on: () => () => { } }
  const session = { header: { origin: 'user' } }
  const forms = { require: () => ({ session }) }
  const drafts = new PersonalPageDrafts()
  drafts.register(ctx as never, forms as never)
  const widget = { type: 'data-query', path: '/api/v1/apps/shaoshi/projects', view: 'bar', columns: ['stage'] }
  expect(await execute({ name: '项目分布', widgets: [widget] }, { agent: { id: 'agent', session } })).toContain('预填 1 张')
  const pending = drafts.pending(session as never)?.widgets?.[0]
  expect(pending).toMatchObject(widget)
  expect(pending && typeof pending === 'object' ? Reflect.get(pending, 'id') : undefined).toMatch(/^[0-9a-f-]+$/u)
  expect(JSON.stringify(schema)).toContain('groupBy')
  expect(JSON.stringify(schema)).toContain('唯一标识')
})
it('非法卡片在宿主报错，待确认请求保持空', () => {
  let execute: (args: object, exec: object) => Promise<string> = async () => ''
  const ctx = { tools: { register: (tool: { execute: typeof execute }) => { execute = tool.execute; return () => { } } },
    effect: (fn: () => unknown) => fn(), on: () => () => { } }
  const session = { header: { origin: 'user' } }
  const drafts = new PersonalPageDrafts(); drafts.register(ctx as never, { require: () => ({ session }) } as never)
  expect(() => execute({ widgets: [{ type: 'data-query', path: 'https://bad.test' }] },
    { agent: { id: 'agent', session } })).toThrow('第 1 张卡片')
  expect(drafts.pending(session as never)).toBeNull()
})
