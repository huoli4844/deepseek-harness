/** 经真实 Loader 组合验证模型工具可发现、可查询和可随插件卸载。 */
import { Context } from '@deepseek-ai/cordis'
import Loader from '@deepseek-ai/cordis-plugin-loader'
import Include from '@deepseek-ai/cordis-plugin-include'
import Tools from '@deepseek-ai/dsh-tools'
import * as NativeTools from '@deepseek-ai/dsh-tool-registry-native'
import SystemPrompt from '@deepseek-ai/dsh-system-prompt'
import SessionProjectionRegistry from '@deepseek-ai/dsh-session-projection'
import PersistedSessionDataService from '@deepseek-ai/dsh-session-data-persisted'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { expect, it, vi } from 'vitest'
import * as Hangyu from '../src/index.ts'

it('Loader 挂载航宇后可按目录查询，卸载后模型看不到航宇工具', async () => {
  const root = await mkdtemp(join(tmpdir(), 'hangyu-query-loader-'))
  const ctx = new Context()
  const path = '/api/v1/hangyu/manufacturing/records'
  const specification = { paths: { [path]: { get: { operationId: 'records', summary: '物料查询',
    'x-hangyu-query': true, parameters: [{ name: 'domain', in: 'query', required: true,
      schema: { type: 'string', enum: ['materials'] } }], responses: {} } } } }
  const fetcher = vi.fn<typeof fetch>(async input => Response.json((input as URL).pathname === '/openapi.json' ? specification
    : { dataset_code: 'hangyu-manufacturing-prototype', dataset_version: 1,
      data_kind: 'simulation', as_of_at: '2026-12-02', total: 1,
      items: [{ material_id: 'MAT-KIT-06', variance: -110 }] }))
  vi.stubGlobal('fetch', fetcher)
  try {
    await writeFile(join(root, 'cordis.yml'), [
      '- name: test-session-data', '- name: test-projections', '- name: test-system-prompt',
      '- name: test-tools', '- name: test-native', '- name: test-hangyu', '',
    ].join('\n'))
    ctx.baseUrl = pathToFileURL(root).href + '/'
    await ctx.plugin(Loader)
    ctx.loader.builtins.include = Include
    const modules = new Map<string, unknown>([['test-session-data', PersistedSessionDataService],
      ['test-system-prompt', SystemPrompt], ['test-tools', Tools],
      ['test-projections', SessionProjectionRegistry],
      ['test-native', NativeTools], ['test-hangyu', Hangyu]])
    Object.defineProperty(ctx.loader, 'internal', { configurable: true, value: { version: 'v2', async import(name: string) {
      if (!modules.has(name)) throw new Error(`未登记的测试插件 ${name}`)
      return modules.get(name)
    } } })
    await ctx.loader.create({ name: 'cordis:include', config: { path: pathToFileURL(join(root, 'cordis.yml')).href } })
    await ctx.loader.await()
    expect(ctx.tools.getAll().map(tool => tool.name))
      .toEqual(['hangyu_api_search', 'hangyu_api_describe', 'hangyu_api_query', 'hangyu_business_process'])
    expect(ctx.tools.getAll().map(tool => ({ name: tool.name, description: tool.description,
      parameters: tool.parameters }))).toMatchSnapshot()
    const exec = { agent: {}, signal: new AbortController().signal } as never
    const search = await ctx.tools.get('hangyu_api_search')!.execute({ query: '物料' }, exec)
    expect(JSON.parse(search as string)).toMatchObject({ count: 1 })
    const definition = await ctx.tools.get('hangyu_api_describe')!.execute({ path }, exec)
    expect(JSON.parse(definition as string)).toMatchObject({ data: { method: 'GET' } })
    const result = await ctx.tools.get('hangyu_api_query')!.execute({ path, params: { domain: 'materials' } }, exec)
    expect(JSON.parse(result as string)).toMatchObject({ data: { items: [{ variance: -110 }] } })
    const entry = [...ctx.loader.entries()].find(item => item.options.name === 'test-hangyu')
    expect(entry?.fiber).toBeTruthy()
    await entry!.fiber!.dispose()
    expect(ctx.tools.getAll().map(tool => tool.name)).toEqual([])
  } finally {
    vi.unstubAllGlobals()
    await ctx.fiber.dispose()
    await rm(root, { recursive: true, force: true })
  }
})
