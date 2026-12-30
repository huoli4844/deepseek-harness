/** 项目待办贡献测试：读取项目工作台个人事项与岗位投影补齐，受限时不输出伪造事项，跳转目标为项目工作台。 */
import { expect, it } from 'vitest'
import type { ProjectHome } from '../src/client/modules/platform-home/project-home-model.ts'
import { createProjectMyWorkContribution, projectMyWorkData } from '../src/client/modules/platform-home/project-my-work.ts'

const headers = { authorization: 'Bearer token', 'X-Active-Tenant': '3' }
const baseHome: ProjectHome = {
  name: '项目工作台', employee: { tenantId: '3', userId: 7 }, rows: [], items: [], projects: [],
}
const fullHome: ProjectHome = {
  ...baseHome,
  my_tasks: [{ id: 1, name: '完成里程碑评审', code: 'T-1', project_name: '项目甲', owner_name: '张三', plan_end: '2026-12-31', status: 'in_progress' }],
  risks: [{ id: 2, title: '供应延期', risk_code: 'R-1', project_name: '项目甲', handler_name: '张三', deadline: '2026-12-28', status: 'open' }],
  gates: [],
  milestones: [],
}
function response(body: unknown, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => body }
}

it('读取项目个人事项并指向项目工作台', async () => {
  const requested: string[] = []
  const source = createProjectMyWorkContribution({
    readAuth: () => headers,
    fetchImpl: async (url) => {
      requested.push(url)
      if (url.includes('basic=1')) return response(fullHome)
      return response({ items: [] })
    },
  })
  expect(source.panelId).toBe('yuanshu-project-management')
  expect(source.openLabel).toBe('打开项目工作台')
  const result = await source.load(new AbortController().signal)
  expect(result.state).toBe('ready')
  expect(result.items.map(item => item.title)).toEqual(['T-1 · 完成里程碑评审', 'R-1 · 供应延期'])
  expect(result.items.map(item => item.status)).toEqual(['我的任务', '我的风险'])
  expect(result.items[1]?.tone).toBe('warn')
  expect(result.summary).toBe('共 2 项')
  expect(requested.some(url => url.includes('basic=1'))).toBe(true)
})

it('项目基础投影可用但岗位个人投影不可用时保持就绪并说明未返回个人待办', async () => {
  const source = createProjectMyWorkContribution({
    readAuth: () => headers,
    fetchImpl: async url => url.includes('basic=1') ? response(baseHome) : response({}, 503),
  })
  const result = await source.load(new AbortController().signal)
  expect(result.state).toBe('ready')
  expect(result.items).toEqual([])
  expect(result.emptyText).toContain('未返回个人待办明细')
})

it('项目首页缺少个人字段时从岗位工作台 assistant 投影补齐风险和任务', async () => {
  const requested: string[] = []
  const source = createProjectMyWorkContribution({
    readAuth: () => headers,
    fetchImpl: async (url) => {
      requested.push(url)
      if (url.includes('section=assistant')) {
        return response({
          items: [
            { kind: 'task', id: 8, title: '确认样件评审计划', code: 'T-8', project: '项目乙', owner: '李四', deadline: '2027-01-05', status: 'open' },
            { kind: 'risk', id: 9, title: '交付延期风险', code: 'R-9', project: '项目乙', owner: '李四', status: 'open' },
          ],
        })
      }
      if (url.includes('basic=1')) return response(baseHome)
      return response(baseHome)
    },
  })
  const result = await source.load(new AbortController().signal)
  expect(result.state).toBe('ready')
  expect(result.items.map(item => item.title)).toEqual(['T-8 · 确认样件评审计划', 'R-9 · 交付延期风险'])
  expect(result.items.map(item => item.status)).toEqual(['我的任务', '我的风险'])
  expect(requested.some(url => url.includes('section=assistant'))).toBe(true)
})

it('缺少登录凭证或授权被拒绝时返回受限状态且不输出待办', async () => {
  const noAuth = await createProjectMyWorkContribution({ readAuth: () => undefined, fetchImpl: async () => response({}) })
    .load(new AbortController().signal)
  expect(noAuth.state).toBe('denied')
  expect(noAuth.items).toEqual([])
  const denied = await createProjectMyWorkContribution({
    readAuth: () => headers,
    fetchImpl: async () => response({}, 401),
  }).load(new AbortController().signal)
  expect(denied.state).toBe('denied')
  expect(denied.deniedText).toContain('完成授权或登录')
})

it('工作台未返回个人字段时保持空事项并提示前往项目工作台', () => {
  const data = projectMyWorkData(baseHome)
  expect(data.state).toBe('ready')
  expect(data.items).toEqual([])
  expect(data.emptyText).toContain('未返回个人待办明细')
})
