/** 流程工具的调用边界：绑定主对话、目标参数互斥、按需读取和租户重验。 */
import { expect, it, vi } from 'vitest'
import { registerFlowGuideTools } from '../src/plugins/yuanshu-business-flow-guide/tools.ts'
vi.mock('@deepseek-ai/dsh-tools', () => ({ defineTool: (tool: unknown) => tool }))
function fixture() {
  let execute: (args: object, exec: object) => Promise<string> = async () => ''
  const session = { id: 'main', header: { origin: 'user' } }
  const lease = { session, credential: { tenant: '7', authorization: 'Bearer private-test' } }
  const ctx = { tools: { register: (tool: { execute: typeof execute }) => { execute = tool.execute; return () => { } } },
    effect: (fn: () => unknown) => fn(), on: () => () => { } }
  const forms = { require: vi.fn(() => lease), browser: vi.fn(() => lease) }
  const source = { list: vi.fn(async () => ({ items: [{ key: 'procurement' }] })),
    context: vi.fn(async () => ({ state: 'unknown', candidates: [] })),
    evidence: vi.fn(async () => ({ evidence_json: '{"id":42}', source: { path: '/api/v1/items/{id}' } })),
    afterSuccess: vi.fn(async () => ({ state: 'unknown' })) }
  const selected = vi.fn(async () => 'procurement'), latest = vi.fn(async () => undefined)
  registerFlowGuideTools(ctx as never, forms as never, source as never, latest, selected)
  return { execute: (args: object, agent = { id: 'main', session }) => execute(args, { agent, signal: new AbortController().signal }),
    source, session, forms, selected }
}
it('只读查询在主会话运行，返回目录不包含凭证；子会话或身份不一致被拒绝', async () => {
  const f = fixture()
  const result = await f.execute({ mode: 'list', query: '采购' })
  expect(result).toContain('procurement')
  expect(result).not.toContain('private-test')
  expect(f.forms.browser).toHaveBeenCalledOnce()
  await expect(f.execute({ mode: 'list' }, { id: 'other', session: { ...f.session, header: { origin: 'subagent' } } }))
    .rejects.toThrow('主对话')
  expect(f.source.list).toHaveBeenCalledOnce()
})
it('单据与项目条件不能混用；只在读取成功后保存当前流程选择', async () => {
  const f = fixture()
  await expect(f.execute({ mode: 'context', flow_key: 'procurement', document_type: 'purchase-order', document_id: '1', project_code: 'P' }))
    .rejects.toThrow('不能混用')
  expect(f.source.context).not.toHaveBeenCalled()
  await f.execute({ mode: 'context', flow_key: 'procurement', document_type: 'purchase-order', document_id: '1' })
  expect(f.source.context).toHaveBeenCalledOnce()
  expect(f.selected).toHaveBeenCalledWith(expect.anything(), 'procurement')
})
it('无历史回执时明确无法恢复，不触发下一步或新建单据', async () => {
  const f = fixture()
  expect(await f.execute({ mode: 'resume' })).toContain('没有可恢复')
  expect(f.source.afterSuccess).not.toHaveBeenCalled()
})

it('图谱上下文未知不阻断按正式节点能力继续查询原业务证据', async () => {
  const f = fixture()
  expect(await f.execute({ mode: 'context', flow_key: 'procurement', document_type: 'purchase-order', document_id: '42' }))
    .toContain('unknown')
  const result = await f.execute({ mode: 'evidence', flow_key: 'procurement', node_key: 'order',
    path: '/api/v1/items/{id}', params: { id: 42 } })
  expect(result).toContain('evidence_json')
  expect(f.source.evidence).toHaveBeenCalledWith(expect.anything(), 'procurement', 'order', '/api/v1/items/{id}', { id: 42 }, expect.anything(), 'zh')
})
