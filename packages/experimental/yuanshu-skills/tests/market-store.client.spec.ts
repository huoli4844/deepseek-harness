// @vitest-environment jsdom
/** 市场数据层：技能/智能体归一化、本机安装比对、本机页签合并与插件清单映射。 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { agentsFromPayload, fetchMarketCards, rowsFromPayload, searchMarketCards, uploadLocalAgent, uploadLocalSkill } from '../src/client/skills-store.ts'
import type { MarketCard, MarketDependencies } from '../src/client/skills-store.ts'

afterEach(() => {
  localStorage.clear()
  vi.unstubAllGlobals()
})

const DEPS: MarketDependencies = { loadPlugins: async () => [], loadAgentPresets: async () => [] }

function stubFetch(responses: Record<string, unknown>): void {
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
    const body = responses[url]
    if (body === undefined) throw new Error(`unexpected fetch: ${url}`)
    return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } })
  }))
}

it('技能清单响应归一化为展示字段', () => {
  const rows = rowsFromPayload({ code: 200, data: { list: [
    {
      id: 1, name: '周报助手', latest_version: '1.2.0', publish_status: 'published', summary: '生成周报',
      tags: ['办公', { name: '报告' }],
    },
  ] } })
  expect(rows).toEqual([
    expect.objectContaining({
      id: '1', name: '周报助手', version: '1.2.0', status: 'published', description: '生成周报',
      tags: ['办公', '报告'],
    }),
  ])
})

it('能力标签兼容分隔字符串并截断到四个', () => {
  const rows = rowsFromPayload({ data: [
    { id: 'a', name: '技能A', keywords: '检索, 整理、校对;归档, 额外' },
  ] })
  expect(rows[0]?.tags).toEqual(['检索', '整理', '校对', '归档'])
})

it('智能体目录优先读取 latest_version，缺失时回落到版本列表', () => {
  const agents = agentsFromPayload({ data: { items: [
    { code: 'report-agent', name: '报表智能体', latest_version: '2.0.0' },
    { code: 'ops-agent', name: '运维智能体', versions: [{ version: '0.9.0' }] },
    { name: '缺少编码的条目' },
  ] } })
  expect(agents.map(agent => [agent.code, agent.version])).toEqual([['report-agent', '2.0.0'], ['ops-agent', '0.9.0']])
})

describe('fetchMarketCards', () => {
  it('技能卡片按名称或标识比对本机与内置技能标注已安装', async () => {
    localStorage.setItem('workbench-client-token', 'token')
    stubFetch({
      '/yuanshu-skills/skills': { data: { list: [
        { id: 'weekly', name: '周报助手' },
        { id: 'ops-report', name: 'ops-report' },
        { id: 'bundled', name: 'yuanshu-todo' },
        { id: 'other', name: '其他技能' },
      ] } },
      '/yuanshu-workbench/skill-store/local': { data: ['周报助手', 'ops-report'] },
      '/yuanshu-workbench/skill-store/bundled': { data: [{ name: 'yuanshu-todo', description: '待办技能' }] },
    })
    const cards = await fetchMarketCards('skills', DEPS, new AbortController().signal)
    expect(cards.map(card => card.installed)).toEqual([true, true, true, false])
    expect(cards.every(card => card.kind === 'skill')).toBe(true)
  })

  it('智能体卡片按编码比对本机智能体包标注已安装', async () => {
    localStorage.setItem('workbench-client-token', 'token')
    stubFetch({
      '/yuanshu-workbench/agent-store': { data: { items: [
        { code: 'report-agent', name: '报表智能体', latest_version: '2.0.0' },
      ] } },
      '/yuanshu-workbench/agent-store/local': { data: [{ code: 'report-agent', name: '报表智能体', version: '1.0.0' }] },
    })
    const cards = await fetchMarketCards('agents', DEPS, new AbortController().signal)
    expect(cards).toHaveLength(1)
    expect(cards[0]).toMatchObject({ kind: 'agent', id: 'report-agent', installed: true,
      localVersion: '1.0.0', remoteVersion: '2.0.0' })
  })

  it('本机智能体目录读取失败时不阻断卡片加载，全部标注未安装', async () => {
    localStorage.setItem('workbench-client-token', 'token')
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
      if (url.endsWith('/agent-store/local')) return new Response('boom', { status: 500 })
      return new Response(JSON.stringify({ data: { items: [
        { code: 'report-agent', name: '报表智能体', latest_version: '2.0.0' },
      ] } }), { status: 200, headers: { 'content-type': 'application/json' } })
    }))
    const cards = await fetchMarketCards('agents', DEPS, new AbortController().signal)
    expect(cards.map(card => card.installed)).toEqual([false])
  })

  it('本机技能页签合并内置技能与本机技能并按名称去重', async () => {
    localStorage.setItem('workbench-client-token', 'token')
    stubFetch({
      '/yuanshu-workbench/skill-store/bundled': { data: [
        { name: 'yuanshu-todo', description: '待办技能' },
        { name: '周报助手', description: '重名内置' },
      ] },
      '/yuanshu-workbench/skill-store/local': { data: ['周报助手', 'ops-report'] },
    })
    const cards = await fetchMarketCards('localSkills', DEPS, new AbortController().signal)
    expect(cards.map(card => [card.kind, card.name, card.local])).toEqual([
      ['skill', 'yuanshu-todo', true],
      ['skill', '周报助手', true],
      ['skill', 'ops-report', true],
    ])
    // 重名时保留先出现的内置技能版本，它携带 SKILL.md 描述。
    expect(cards.find(card => card.name === '周报助手')?.description).toBe('重名内置')
  })

  it('本机智能体页签合并宿主预设与本机智能体包并按名称去重', async () => {
    localStorage.setItem('workbench-client-token', 'token')
    stubFetch({
      '/yuanshu-workbench/agent-store/local': { data: [{ code: 'report-agent', name: '报表智能体', version: '1.0.0' }] },
      '/yuanshu-workbench/agent-store': { data: { items: [
        { code: 'report-agent', name: '报表智能体', latest_version: '2.0.0' },
      ] } },
    })
    const cards = await fetchMarketCards('localAgents', {
      ...DEPS,
      loadAgentPresets: async () => [
        { id: 'workbench', name: '报表智能体', description: '与本地包重名' },
        { id: 'ops', name: '运维智能体', description: '平台预设' },
      ],
    }, new AbortController().signal)
    expect(cards.map(card => [card.kind, card.name, card.local])).toEqual([
      ['agent', '报表智能体', true],
      ['agent', '运维智能体', true],
    ])
  })

  it('已安装插件页签卡片来自注入清单，并比对后台版本标记不一致', async () => {
    localStorage.setItem('workbench-client-token', 'token')
    stubFetch({
      '/yuanshu-skills/workbench-plugins?page=1&page_size=100': { data: { list: [
        { id: 21, plugin_key: 'terminal-panel', name: 'terminal-panel', scope: 'tenant', category: '',
          description: '终端面板', icon: '', mandatory: false, published: true, platform_shared: false,
          allowed_version_range: '' },
      ], total: 1, platform_admin: true } },
      '/yuanshu-skills/workbench-plugins/21': { data: {
        plugin: { id: 21, plugin_key: 'terminal-panel', name: 'terminal-panel', scope: 'tenant', category: '',
          description: '终端面板', icon: '', mandatory: false, published: true, platform_shared: false,
          allowed_version_range: '' },
        versions: [{ id: 31, plugin_id: 21, version: '2.0.0', filename: 'terminal.zip', workbench_version_range: '',
          release_notes: '', published: true, is_recommended: true }],
      } },
    })
    const cards = await fetchMarketCards('localPlugins', {
      ...DEPS,
      loadPlugins: async () => [
        { name: 'terminal-panel', version: '1.0.0', description: '终端面板', enabled: true },
        { name: 'inspector', version: '', description: '', enabled: false },
      ],
    }, new AbortController().signal)
    expect(cards).toEqual([
      expect.objectContaining({ kind: 'plugin', id: 'terminal-panel', installed: true, local: true, enabled: true,
        localVersion: '1.0.0', remoteVersion: '2.0.0', remotePluginId: '21', remoteVersionId: '31' }),
      expect.objectContaining({ kind: 'plugin', id: 'inspector', installed: true, local: true, enabled: false,
        localVersion: '', remoteVersion: '' }),
    ])
  })
})

it('市场卡片搜索覆盖名称、描述与标签，空查询保持原列表', () => {
  const cards: readonly MarketCard[] = [
    { kind: 'plugin', id: 'dsh-context', name: '上下文 (dsh-context)', version: '0.95.3', status: '', description: '上下文洞察插件', updatedAt: '', tags: [], installed: true, local: false, enabled: true, localVersion: '', remoteVersion: '0.95.3', raw: null },
    { kind: 'skill', id: 'weekly', name: '周报助手', version: '1.0.0', status: '', description: '生成周报', updatedAt: '', tags: ['办公'], installed: false, local: false, enabled: undefined, localVersion: '', remoteVersion: '1.0.0', raw: null },
  ]
  expect(searchMarketCards(cards, '')).toBe(cards)
  expect(searchMarketCards(cards, '   ')).toBe(cards)
  expect(searchMarketCards(cards, 'context').map(card => card.id)).toEqual(['dsh-context'])
  expect(searchMarketCards(cards, '办公').map(card => card.id)).toEqual(['weekly'])
  expect(searchMarketCards(cards, '周报').map(card => card.id)).toEqual(['weekly'])
})

describe('uploadLocal', () => {
  it('上传本机技能提交技能名称到 local/upload', async () => {
    localStorage.setItem('workbench-client-token', 'token')
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ data: { name: '周报助手' } }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    await uploadLocalSkill('周报助手', new AbortController().signal)
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('/yuanshu-workbench/skill-store/local/upload')
    expect(init.method).toBe('POST')
    expect(JSON.parse(init.body as string)).toEqual({ name: '周报助手' })
  })

  it('上传本机智能体提交到 agent-store/local/{code}', async () => {
    localStorage.setItem('workbench-client-token', 'token')
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ data: { code: 'report-agent' } }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    await uploadLocalAgent('report-agent', new AbortController().signal)
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('/yuanshu-workbench/agent-store/local/report-agent')
    expect(init.method).toBe('POST')
  })
})
