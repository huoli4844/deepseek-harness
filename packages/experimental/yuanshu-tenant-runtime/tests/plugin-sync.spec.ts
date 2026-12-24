/** 后台生效插件清单、下载缓存与激活同步测试。 */
import { createHash } from 'node:crypto'
import { existsSync, mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { strToU8, zipSync } from 'fflate'
import { afterEach, expect, it, vi } from 'vitest'
import type { EntryOptions } from '@deepseek-ai/cordis-plugin-loader'
import { fetchEffectivePlugins, resolveCachedPlugin, type EffectivePlugin } from '../src/plugin-sync.ts'
import { registerTenantRuntime, type TenantLoader } from '../src/tenant-runtime.ts'

class FakeLoader implements TenantLoader {
  readonly entries = new Map<string, EntryOptions>()
  has(id: string): boolean { return this.entries.has(id) }
  snapshot(id: string): EntryOptions | undefined {
    const entry = this.entries.get(id)
    return entry === undefined ? undefined : structuredClone(entry)
  }
  async create(options: EntryOptions): Promise<void> { this.entries.set(options.id, structuredClone(options)) }
  async update(): Promise<void> {}
  remove(id: string): void { this.entries.delete(id) }
}

function pluginArchive(manifest: Record<string, unknown>): { bytes: Uint8Array; body: ArrayBuffer; sha256: string } {
  const bytes = zipSync({
    'package.json': strToU8(JSON.stringify(manifest)),
    'lib/index.js': strToU8('export const name = "demo"\n'),
  })
  const body = new ArrayBuffer(bytes.byteLength)
  new Uint8Array(body).set(bytes)
  return { bytes, body, sha256: createHash('sha256').update(bytes).digest('hex') }
}

const PLUGIN: EffectivePlugin = {
  id: 14,
  pluginKey: 'dsh-yuanshu-demo',
  name: '@deepseek-ai/dsh-yuanshu-demo',
  description: '演示插件',
  versions: [],
}
const MANIFEST = {
  name: '@deepseek-ai/dsh-yuanshu-demo',
  version: '0.3.0-rc.4',
  description: '演示插件',
  exports: { '.': { default: './lib/index.js' } },
  dsh: { client: { platform: 'web' } },
}

afterEach(() => { vi.unstubAllGlobals() })

it('下载并校验 ZIP，解压后复用缓存', async () => {
  const archive = pluginArchive(MANIFEST)
  const root = mkdtempSync(join(tmpdir(), 'yuanshu-plugin-cache-'))
  const plugin: EffectivePlugin = {
    ...PLUGIN,
    versions: [{ id: 8, version: '0.3.0-rc.4', sha256: archive.sha256, size_bytes: archive.bytes.byteLength }],
  }
  const fetchMock = vi.fn<typeof fetch>(async () => new Response(archive.body, { status: 200, headers: { 'x-checksum-sha256': archive.sha256 } }))
  const version = plugin.versions[0]
  if (version === undefined) throw new Error('missing test version')
  const cached = await resolveCachedPlugin(
    'https://test.invalid', 'Bearer token', '5', plugin, version, '0.4.0-alpha.1', root,
    AbortSignal.timeout(5000), { fetchImpl: fetchMock },
  )
  expect(fetchMock).toHaveBeenCalledOnce()
  expect(cached.packageName).toBe(MANIFEST.name)
  expect(cached.version).toBe(MANIFEST.version)
  expect(cached.entryPath).toBe(join(cached.dir, 'lib', 'index.js'))
  expect(existsSync(cached.entryPath)).toBe(true)
  expect(JSON.parse(readFileSync(join(cached.dir, 'package.json'), 'utf8'))).toMatchObject({ name: MANIFEST.name })
  const again = await resolveCachedPlugin(
    'https://test.invalid', 'Bearer token', '5', plugin, version, '0.4.0-alpha.1', root,
    AbortSignal.timeout(5000), { fetchImpl: fetchMock },
  )
  expect(fetchMock).toHaveBeenCalledOnce()
  expect(again.entryPath).toBe(cached.entryPath)
})

it('校验和不一致时拒绝写入缓存', async () => {
  const archive = pluginArchive(MANIFEST)
  const root = mkdtempSync(join(tmpdir(), 'yuanshu-plugin-cache-'))
  const plugin: EffectivePlugin = {
    ...PLUGIN,
    versions: [{ id: 8, version: '0.3.0-rc.4', sha256: '0'.repeat(64), size_bytes: archive.bytes.byteLength }],
  }
  const fetchMock = vi.fn<typeof fetch>(async () => new Response(archive.body, { status: 200 }))
  const version = plugin.versions[0]
  if (version === undefined) throw new Error('missing test version')
  await expect(resolveCachedPlugin(
    'https://test.invalid', 'Bearer token', '5', plugin, version, '0.4.0-alpha.1', root,
    AbortSignal.timeout(5000), { fetchImpl: fetchMock },
  )).rejects.toMatchObject({ code: 'checksum-mismatch' })
})

it('解析后台生效清单并处理未授权与不可用', async () => {
  const okFetch = vi.fn<typeof fetch>(async () => Response.json({ code: 200, data: { list: [{
    id: 14, plugin_key: 'dsh-yuanshu-demo', name: MANIFEST.name, description: '演示',
    versions: [{ id: 8, version: '0.3.0-rc.4', sha256: 'a'.repeat(64), size_bytes: 10 }],
  }] } }))
  const parsed = await fetchEffectivePlugins('https://test.invalid', 'Bearer t', '5', '0.4.0-alpha.1',
    AbortSignal.timeout(5000), okFetch)
  expect(parsed).toEqual({ kind: 'ok', plugins: [{
    id: 14, pluginKey: 'dsh-yuanshu-demo', name: MANIFEST.name, description: '演示',
    versions: [{ id: 8, version: '0.3.0-rc.4', sha256: 'a'.repeat(64), size_bytes: 10 }],
  }] })
  const unauthorized = await fetchEffectivePlugins('https://test.invalid', 'Bearer t', '5', '', AbortSignal.timeout(5000),
    vi.fn<typeof fetch>(async () => new Response(null, { status: 401 })))
  expect(unauthorized).toEqual({ kind: 'unauthorized' })
  const unavailable = await fetchEffectivePlugins('https://test.invalid', 'Bearer t', '5', '', AbortSignal.timeout(5000),
    vi.fn<typeof fetch>(async () => { throw new Error('offline') }))
  expect(unavailable).toEqual({ kind: 'unavailable' })
})

it('激活路由下载后台插件并挂载文件 URL 条目，后台不可用时沿用缓存', async () => {
  const archive = pluginArchive(MANIFEST)
  const plugin: EffectivePlugin = {
    ...PLUGIN,
    versions: [{ id: 8, version: '0.3.0-rc.4', sha256: archive.sha256, size_bytes: archive.bytes.byteLength }],
  }
  let backendOnline = true
  const fetchMock = vi.fn<typeof fetch>(async (input: RequestInfo | URL) => {
    const url = String(input)
    if (url.endsWith('/user/me')) return Response.json({ data: { id: 8 } })
    if (url.endsWith('/user/tenants')) return Response.json({ data: { current: { id: 5, code: 'hangyu' } } })
    if (!backendOnline) return Response.json({ code: 503 }, { status: 503 })
    if (url.includes('/download')) return new Response(archive.body, { status: 200, headers: { 'x-checksum-sha256': archive.sha256 } })
    if (url.includes('/me/workbench-plugins')) return Response.json({ code: 200, data: { list: [{
      id: plugin.id,
      plugin_key: plugin.pluginKey,
      name: plugin.name,
      description: plugin.description,
      versions: plugin.versions,
    }] } })
    return new Response(null, { status: 404 })
  })
  vi.stubGlobal('fetch', fetchMock)
  const root = mkdtempSync(join(tmpdir(), 'yuanshu-runtime-sync-'))
  const pluginsDir = join(root, 'plugins')
  const loader = new FakeLoader()
  let handle: ((req: unknown, res: unknown) => Promise<void>) | undefined
  const ctx = {
    effect: (fn: () => void) => { fn() },
    webServer: { register: (route: { handler: (req: unknown, res: unknown) => Promise<void> }) => { handle = route.handler } },
    logger: { warn: vi.fn(), info: vi.fn() },
  }
  registerTenantRuntime(ctx as never, {
    api: 'https://test.invalid', tenantsDir: '', pluginsDir, workbenchVersion: '0.4.0-alpha.1', loader,
    fetchImpl: fetchMock,
  })
  const post = async (path = '/activate') => {
    const res = Object.assign(new (await import('node:events')).EventEmitter(), { writeHead: vi.fn(), end: vi.fn() })
    await handle?.({
      url: `/yuanshu-tenant${path}`, method: 'POST',
      headers: { authorization: 'Bearer t', 'x-active-tenant': '5', 'sec-fetch-site': 'same-origin' },
    }, res)
    return { status: res.writeHead.mock.calls[0]?.[0] as number, body: JSON.parse(String(res.end.mock.calls[0]?.[0] ?? '{}')) as { data?: unknown } }
  }
  expect((await post()).status).toBe(200)
  const entry = loader.entries.get('dsh-yuanshu-demo')
  expect(entry?.name).toMatch(/^file:\/\/.+\/lib\/index\.js$/u)
  expect(String(entry?.name)).toContain('/plugins/14/8/lib/index.js')
  expect(JSON.parse(readFileSync(join(pluginsDir, 'state', '5', '8.json'), 'utf8'))).toMatchObject({
    plugins: [{ pluginId: 14, versionId: 8, packageName: MANIFEST.name }],
  })
  backendOnline = false
  expect((await post('/deactivate')).status).toBe(200)
  expect(loader.entries.has('dsh-yuanshu-demo')).toBe(false)
  expect((await post()).status).toBe(200)
  expect(loader.entries.has('dsh-yuanshu-demo')).toBe(true)
})
