/** 财务工资参考数据读取；验证原生授权查询路径、独立失败和完整分页。 */
import { expect, it, vi } from 'vitest'
import { createFinanceSource } from '../src/client/modules/finance-center/source.ts'
import { BusinessReadError } from '@deepseek-ai/dsh-yuanshu-platform-core/client'

it('工资使用人力动态资源接口，工资权限失败不影响付款集合', async () => {
  const read = vi.fn(async (resource: string, params: Readonly<Record<string, string>>) => {
    if (resource === 'hr/{resource}' && params.resource === 'payroll-runs') throw new BusinessReadError(403)
    return { items: [], total: 0 }
  })
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  try {
    const result = await createFinanceSource({ projects: async () => [], read })(new AbortController().signal)
    expect(result.requests.state).toBe('ready')
    expect(result.expenditure?.runs.state).toBe('denied')
    expect(result.expenditure?.payroll.state).toBe('ready')
    expect(read.mock.calls.some(([resource, params]) => resource === 'hr/{resource}' && params.resource === 'payroll-items')).toBe(true)
  } finally { log.mockRestore() }
})
