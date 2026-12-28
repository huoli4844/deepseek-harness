// @vitest-environment jsdom
/** 后台技能与智能体编辑删除的数据层请求与视图模型转换。 */
import { afterEach, expect, it, vi } from 'vitest'
import type { CatalogAdminTarget } from '../src/client/catalog-admin-model.ts'
import { deleteAgent, deleteSkill, fetchSkillDetail, listDictOptions, saveAgent, updateSkill }
  from '../src/client/catalog-admin-source.ts'
import { agentDraftFromTarget, agentUpdatePayload, catalogAdminErrorMessage, categoryOptionsWithCurrent,
  parseTagText, skillDraftFromDetail, skillUpdatePayload, validateAgentDraft, validateSkillDraft }
  from '../src/client/catalog-admin-viewmodel.ts'

const SKILL_TARGET: CatalogAdminTarget = {
  kind: 'skill', mode: 'edit', id: '12', name: '周报助手', description: '生成周报', tags: ['办公'],
}
const AGENT_TARGET: CatalogAdminTarget = {
  kind: 'agent', mode: 'edit', id: 'report-agent', name: '报表智能体', description: '生成报表', tags: ['办公', '报告'],
}

function jsonBody(init: RequestInit | undefined): unknown {
  return typeof init?.body === 'string' ? JSON.parse(init.body) : undefined
}

function login(): void {
  localStorage.setItem('workbench-client-token', 'token')
  localStorage.setItem('yuanshu-active-tenant', '18')
}

function mockFetch(body: unknown = { code: 200, data: {} }) {
  const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
    Response.json(body, { status: 200 }))
  vi.stubGlobal('fetch', fetchMock)
  login()
  return fetchMock
}

afterEach(() => {
  localStorage.clear()
  vi.unstubAllGlobals()
})

it('技能详情、字典与编辑删除请求映射到同源路由并携带登录令牌', async () => {
  const fetchMock = mockFetch({ code: 200, data: {
    id: 12, name: 'weekly', display_name: '周报助手', description: '生成周报', category: 'office',
    version: '1.2.0', tags: ['办公', { name: '报告' }], content: '# 周报', author: '元枢',
  } })
  const detail = await fetchSkillDetail('12', new AbortController().signal)
  expect(detail).toMatchObject({ id: '12', name: 'weekly', displayName: '周报助手', description: '生成周报',
    category: 'office', version: '1.2.0', tags: '办公, 报告', content: '# 周报', author: '元枢' })
  expect(fetchMock.mock.calls[0]?.[0]).toBe('/yuanshu-skills/skills/12')
  expect(new Headers(fetchMock.mock.calls[0]?.[1]?.headers).get('authorization')).toBe('Bearer token')
  expect(new Headers(fetchMock.mock.calls[0]?.[1]?.headers).get('x-active-tenant')).toBe('18')

  mockFetch({ code: 200, data: [{ value: 'office', label: '办公', status: 1 }, { value: 'off', label: '停用', status: 0 }] })
  await expect(listDictOptions('skill_category', new AbortController().signal)).resolves.toEqual([
    { value: 'office', label: '办公' },
  ])

  const writeMock = mockFetch({ code: 200, data: {} })
  await updateSkill('12', { display_name: '周报助手新版' }, new AbortController().signal)
  await deleteSkill('12', new AbortController().signal)
  expect(writeMock.mock.calls[0]?.[0]).toBe('/yuanshu-skills/skills/12')
  expect(writeMock.mock.calls[0]?.[1]?.method).toBe('PUT')
  expect(jsonBody(writeMock.mock.calls[0]?.[1])).toEqual({ display_name: '周报助手新版' })
  expect(writeMock.mock.calls[1]?.[0]).toBe('/yuanshu-skills/skills/12?force=true')
  expect(writeMock.mock.calls[1]?.[1]?.method).toBe('DELETE')
})

it('智能体保存与删除请求映射到市场代理路由', async () => {
  const fetchMock = mockFetch({ code: 200, data: {} })
  await saveAgent({ code: 'report-agent', name: '报表智能体', description: '生成报表', tags: ['办公'] },
    new AbortController().signal)
  await deleteAgent('report-agent', new AbortController().signal)
  expect(fetchMock.mock.calls[0]?.[0]).toBe('/yuanshu-skills/agents')
  expect(fetchMock.mock.calls[0]?.[1]?.method).toBe('POST')
  expect(jsonBody(fetchMock.mock.calls[0]?.[1])).toEqual({
    code: 'report-agent', name: '报表智能体', description: '生成报表', tags: ['办公'],
  })
  expect(fetchMock.mock.calls[1]?.[0]).toBe('/yuanshu-skills/agents/report-agent')
  expect(fetchMock.mock.calls[1]?.[1]?.method).toBe('DELETE')
})

it('技能编辑只提交发生变化的字段并规范化标签', async () => {
  const detail = {
    id: '12', name: 'weekly', displayName: '周报助手', description: '生成周报', category: 'office',
    version: '1.2.0', tags: '办公', content: '# 周报', author: '元枢', raw: {},
  }
  const draft = skillDraftFromDetail(detail)
  expect(skillUpdatePayload(detail, draft)).toBeUndefined()
  const updated = { ...draft, displayName: ' 周报助手新版 ', tags: '办公，报告、办公' }
  expect(skillUpdatePayload(detail, updated)).toEqual({ display_name: '周报助手新版', tags: '办公, 报告' })
  expect(parseTagText('办公, 报告、办公')).toEqual(['办公', '报告'])
  expect(validateSkillDraft({ ...draft, displayName: ' ' })).toContain('显示名称')
  expect(categoryOptionsWithCurrent([{ value: 'office', label: '办公' }], 'custom')).toEqual([
    { value: 'office', label: '办公' }, { value: 'custom', label: 'custom（当前值）' },
  ])
})

it('智能体编辑草稿、保存字段与错误说明按当前目标生成', () => {
  const draft = agentDraftFromTarget(AGENT_TARGET)
  expect(draft).toEqual({ name: '报表智能体', description: '生成报表', tags: '办公, 报告' })
  expect(agentUpdatePayload(AGENT_TARGET, { ...draft, name: ' 新报表智能体 ', tags: '办公、报告，办公' })).toEqual({
    code: 'report-agent', name: '新报表智能体', description: '生成报表', tags: ['办公', '报告'],
  })
  expect(validateAgentDraft({ ...draft, name: ' ' })).toContain('名称')
  expect(catalogAdminErrorMessage({ status: 403 }, SKILL_TARGET)).toBe('当前账号没有编辑技能的权限')
  expect(catalogAdminErrorMessage({ status: 404 }, { ...AGENT_TARGET, mode: 'delete' })).toContain('删除接口')
  expect(catalogAdminErrorMessage(new Error('技能已发布，请先下线'), SKILL_TARGET)).toBe('技能已发布，请先下线')
})
