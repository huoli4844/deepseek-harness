/** 人力管理读取验证；使用注入接口桩覆盖授权、完整分页和独立失败，不访问云端。 */
import { expect, it, vi } from 'vitest'
import { loadHumanDecisions } from '../src/client/modules/human-center/decision-source.ts'
import { BusinessReadError } from '@deepseek-ai/dsh-yuanshu-platform-core/client'

it('模板路径参数由目录契约传递，工资权限失败不影响人员及项目证据', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  try {
    const calls: string[] = []
    const result = await loadHumanDecisions(new AbortController().signal, () => {}, async (path, params) => {
      calls.push(`${path}:${params.resource ?? params.code ?? ''}`)
      if (params.resource === 'payroll-items') throw new BusinessReadError(403)
      if (path === 'projects') return { total: 1, items: [{ id: 1, code: 'P1', name: '项目甲' }] }
      if (path === 'projects/{code}') return { members: [{ user_id: 1, status: 1 }] }
      return { total: 0, items: [] }
    })
    expect(result.payroll.state).toBe('denied')
    expect(result.people.state).toBe('ready')
    expect(result.projects.state).toBe('ready')
    expect(calls).toContain('hr/{resource}:payroll-runs')
    expect(calls).toContain('projects/{code}/labor-hours:P1')
  } finally { vi.restoreAllMocks() }
})
it('身份切换会终止发布，不继续保留跨身份的数据聚合', async () => {
  await expect(loadHumanDecisions(new AbortController().signal, () => {}, async () => {
    throw new BusinessReadError(409)
  })).rejects.toMatchObject({ status: 409 })
})
