/** 新MCP包装解包回归：传输返回不是业务成功，不完整结果不能当作企业事实。 */
import { expect, it } from 'vitest'
import { mcpBusinessData } from '../src/capability-catalog/business-result.ts'
it('支持structuredContent与单条JSON文本，保持旧投影兼容', () => {
  const payload = { schema_version: '1', outcome: 'returned', data: { status: 200, body: { code: 200, data: { rows: [] } } } }
  expect(mcpBusinessData({ structuredContent: payload })).toEqual({ rows: [] })
  expect(mcpBusinessData({ content: [{ type: 'text', text: JSON.stringify(payload) }] })).toEqual({ rows: [] })
  expect(mcpBusinessData({ structuredContent: { data: { user_id: 1 } } })).toEqual({ user_id: 1 })
})
it('协议错误、工具错误、HTTP或业务错误及超限均不可当作成功', () => {
  for (const outcome of ['failed', 'unknown', 'rejected']) {
    expect(() => mcpBusinessData({ structuredContent: { outcome } })).toThrow()
  }
  for (const result of [{ isError: true }, { error: { code: -1 } },
    { structuredContent: { outcome: 'returned', data: { status: 403, body: { code: 200 } } } },
    { structuredContent: { outcome: 'returned', data: { status: 200, body: { code: 403 } } } },
    { structuredContent: { outcome: 'returned', data: { status: 200, response_state: 'response_too_large', body: { code: 200 } } } }]) {
    expect(() => mcpBusinessData(result)).toThrow()
  }
})
