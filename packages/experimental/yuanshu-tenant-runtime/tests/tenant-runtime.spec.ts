/** 租户目录校验、运行期挂载与释放，以及激活路由的身份校验。 */
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { EventEmitter } from 'node:events'
import { afterEach, expect, it, vi } from 'vitest'
import type { EntryOptions } from '@deepseek-ai/cordis-plugin-loader'
import {
  createTenantMounter, readAvailableTenantPlugins, readTenantPlan, registerTenantRuntime, TenantRuntimeError,
  type TenantEntryPatch, type TenantLoader,
} from '../src/tenant-runtime.ts'

afterEach(() => { vi.unstubAllGlobals() })

function tenantDir(manifest: Record<string, unknown>, patch: string): string {
  const root = mkdtempSync(join(tmpdir(), 'yuanshu-tenant-'))
  const dir = join(root, String(manifest.id))
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'tenant.json'), JSON.stringify(manifest))
  writeFileSync(join(dir, 'cordis.patch.yml'), patch)
  return root
}

/** 内存加载器替身，记录条目状态以便断言回滚。 */
class FakeLoader implements TenantLoader {
  readonly entries = new Map<string, EntryOptions>()

  has(id: string): boolean { return this.entries.has(id) }

  snapshot(id: string): EntryOptions | undefined {
    const entry = this.entries.get(id)
    return entry === undefined ? undefined : structuredClone(entry)
  }

  async create(options: EntryOptions): Promise<void> {
    if (this.entries.has(options.id)) throw new Error('duplicate')
    this.entries.set(options.id, structuredClone(options))
  }

  async update(id: string, changes: TenantEntryPatch): Promise<void> {
    const current = this.entries.get(id)
    if (current === undefined) throw new Error('missing')
    const next: EntryOptions = { ...current }
    if ('disabled' in changes) {
      if (changes.disabled === null || changes.disabled === undefined) delete next.disabled
      else next.disabled = changes.disabled
    }
    if ('config' in changes) {
      if (changes.config === null || changes.config === undefined) delete next.config
      else next.config = changes.config
    }
    this.entries.set(id, next)
  }

  remove(id: string): void { this.entries.delete(id) }
}

it('读取租户计划并按 entries 收窄插入条目', () => {
  const root = tenantDir({ id: '12', name: '航宇智造', entries: ['yuanshu-hangyu'] }, [
    '- id: ui-brand-official',
    '  disabled: true',
    '- insert:',
    '    - id: yuanshu-hangyu',
    "      name: '@deepseek-ai/dsh-yuanshu-hangyu'",
    '    - id: skipped-entry',
    "      name: '@deepseek-ai/dsh-skipped'",
    '',
  ].join('\n'))
  const plan = readTenantPlan(root, '12')
  expect(plan).toMatchObject({ tenant: '12', name: '航宇智造' })
  expect(plan.actions.map(action => action.kind === 'insert' ? action.options.id : action.id))
    .toEqual(['ui-brand-official', 'yuanshu-hangyu'])
})

it('拒绝目录缺失、id 不一致、表达式配置和未知字段', () => {
  expect(() => readTenantPlan('/tmp/yuanshu-missing-tenants', '12')).toThrow(TenantRuntimeError)
  const mismatch = tenantDir({ id: '12' }, '- insert: []\n')
  writeFileSync(join(mismatch, '12', 'tenant.json'), JSON.stringify({ id: 'other' }))
  expect(() => readTenantPlan(mismatch, '12')).toThrow('id 与目录名不一致')
  const expression = tenantDir({ id: '12' }, "- insert:\n    - id: demo\n      name: '@deepseek-ai/dsh-demo'\n      config:\n        url: !!js \"process.env.X\"\n")
  expect(() => readTenantPlan(expression, '12')).toThrow('不支持 !!js 表达式')
  const unknown = tenantDir({ id: '12' }, '- insert:\n    - id: demo\n      name: "@deepseek-ai/dsh-demo"\n      extra: true\n')
  expect(() => readTenantPlan(unknown, '12')).toThrow('不支持的字段')
})

it('挂载后释放会移除插入条目并还原被覆盖的条目', async () => {
  const root = tenantDir({ id: '12' }, [
    '- id: ui-brand-official',
    '  disabled: true',
    '- insert:',
    '    - id: yuanshu-hangyu',
    "      name: '@deepseek-ai/dsh-yuanshu-hangyu'",
    '',
  ].join('\n'))
  const loader = new FakeLoader()
  await loader.create({ id: 'ui-brand-official', name: '@deepseek-ai/dsh-brand-official', disabled: false })
  const mounter = createTenantMounter(loader)
  await mounter.mount(readTenantPlan(root, '12'))
  expect(mounter.active()).toBe('12')
  expect(loader.entries.get('ui-brand-official')?.disabled).toBe(true)
  expect(loader.has('yuanshu-hangyu')).toBe(true)
  await mounter.mount(readTenantPlan(root, '12'))
  expect([...loader.entries.keys()].sort()).toEqual(['ui-brand-official', 'yuanshu-hangyu'])
  await mounter.unmount()
  expect(mounter.active()).toBeUndefined()
  expect(loader.has('yuanshu-hangyu')).toBe(false)
  expect(loader.entries.get('ui-brand-official')?.disabled).toBe(false)
})

it('挂载中途失败会回滚已执行的步骤', async () => {
  const root = tenantDir({ id: '12' }, [
    '- id: ui-brand-official',
    '  disabled: true',
    '- insert:',
    '    - id: yuanshu-hangyu',
    "      name: '@deepseek-ai/dsh-yuanshu-hangyu'",
    '    - id: occupied',
    "      name: '@deepseek-ai/dsh-occupied'",
    '',
  ].join('\n'))
  const loader = new FakeLoader()
  await loader.create({ id: 'ui-brand-official', name: '@deepseek-ai/dsh-brand-official', disabled: false })
  await loader.create({ id: 'occupied', name: '@deepseek-ai/dsh-other', disabled: false })
  const mounter = createTenantMounter(loader)
  await expect(mounter.mount(readTenantPlan(root, '12'))).rejects.toMatchObject({ code: 'entry-conflict' })
  expect(loader.has('yuanshu-hangyu')).toBe(false)
  expect(loader.entries.get('ui-brand-official')?.disabled).toBe(false)
  expect(mounter.active()).toBeUndefined()
})

function setupRoute(manifest: Record<string, unknown> = { id: '7' }, prepare?: (root: string) => void) {
  const root = tenantDir(manifest, "- insert:\n    - id: yuanshu-demo\n      name: '@deepseek-ai/dsh-yuanshu-demo'\n")
  prepare?.(root)
  const loader = new FakeLoader()
  type Handler = (req: unknown, res: unknown) => Promise<void>
  let handle: Handler | undefined
  const warn = vi.fn()
  const ctx = {
    effect: (fn: () => void) => { fn() },
    webServer: { register: (route: { handler: Handler }) => { handle = route.handler } },
    logger: { warn },
  }
  const fetch = vi.fn(async (url: string) => {
    if (url.endsWith('/user/me')) return Response.json({ data: { id: 8 } })
    if (url.endsWith('/user/tenants')) return Response.json({ data: { current: { id: 7, code: 'test' } } })
    return new Response(null, { status: 403 })
  })
  vi.stubGlobal('fetch', fetch)
  registerTenantRuntime(ctx as never, { api: 'https://test.invalid', tenantsDir: root, loader })
  const run = async (path: string, init: { method?: string; tenant?: string; headers?: Record<string, string> } = {}) => {
    const res = Object.assign(new EventEmitter(), { writeHead: vi.fn(), end: vi.fn() })
    await handle?.({
      url: `/yuanshu-tenant${path}`,
      method: init.method ?? (path === '/state' ? 'GET' : 'POST'),
      headers: {
        authorization: 'Bearer test',
        'x-active-tenant': init.tenant ?? '7',
        'sec-fetch-site': 'same-origin',
        ...init.headers,
      },
    }, res)
    const status = res.writeHead.mock.calls[0]?.[0] as number
    const body = JSON.parse(String(res.end.mock.calls[0]?.[0] ?? '{}')) as { data?: unknown; error?: { code: string } }
    return { status, body }
  }
  return { run, loader, root, warn }
}

it('激活路由校验同源与租户归属后挂载租户条目', async () => {
  const { run, loader } = setupRoute()
  expect((await run('/activate')).status).toBe(200)
  expect(loader.has('yuanshu-demo')).toBe(true)
  expect((await run('/state', { tenant: '7' })).body.data).toEqual({
    tenant: '7',
    plugins: [{ id: 'yuanshu-demo', name: '@deepseek-ai/dsh-yuanshu-demo', version: '', description: '', enabled: true }],
    available: [{ id: 'yuanshu-demo', name: '@deepseek-ai/dsh-yuanshu-demo', version: '', description: '', enabled: true }],
  })
  expect((await run('/deactivate')).status).toBe(200)
  expect(loader.has('yuanshu-demo')).toBe(false)
})

it('状态接口保留插件元数据供已安装插件展示', async () => {
  const root = tenantDir({ id: '7' }, "- insert:\n    - id: yuanshu-demo\n      name: '@deepseek-ai/dsh-yuanshu-demo'\n")
  const loader = new FakeLoader()
  const mounter = createTenantMounter(loader, id => ({ version: '1.2.3', description: `插件 ${id}` }))
  await mounter.mount(readTenantPlan(root, '7'))
  expect(mounter.plugins()).toEqual([{
    id: 'yuanshu-demo', name: '@deepseek-ai/dsh-yuanshu-demo', version: '1.2.3', description: '插件 yuanshu-demo', enabled: true,
  }])
  await mounter.unmount()
  expect(mounter.plugins()).toEqual([])
})

it('本地全部租户目录声明的插件都可列出并按包名去重', () => {
  const root = tenantDir({ id: '7' }, "- insert:\n    - id: shared\n      name: '@deepseek-ai/dsh-shared'\n    - id: demo\n      name: '@deepseek-ai/dsh-demo'\n")
  const second = join(root, '8')
  mkdirSync(second)
  writeFileSync(join(second, 'tenant.json'), JSON.stringify({ id: '8' }))
  writeFileSync(join(second, 'cordis.patch.yml'), "- insert:\n    - id: shared\n      name: '@deepseek-ai/dsh-shared'\n    - id: extra\n      name: '@deepseek-ai/dsh-extra'\n")
  writeFileSync(join(root, 'README.md'), 'ignored')
  expect(readAvailableTenantPlugins(root, () => ({ version: '1.0.0', description: '' }))).toEqual([
    { id: 'demo', name: '@deepseek-ai/dsh-demo', version: '1.0.0', description: '', enabled: true },
    { id: 'extra', name: '@deepseek-ai/dsh-extra', version: '1.0.0', description: '', enabled: true },
    { id: 'shared', name: '@deepseek-ai/dsh-shared', version: '1.0.0', description: '', enabled: true },
  ])
})

it('激活路由拒绝跨源、租户不匹配和缺失的目录', async () => {
  const { run } = setupRoute()
  expect((await run('/activate', { headers: { 'sec-fetch-site': 'cross-site' } })).status).toBe(403)
  expect((await run('/activate', { tenant: '9' })).status).toBe(403)
  const mismatch = setupRoute({ id: '7' }, (root) => {
    writeFileSync(join(root, '7', 'tenant.json'), JSON.stringify({ id: 'other' }))
  })
  expect((await mismatch.run('/activate')).status).toBe(422)
  const absent = setupRoute()
  expect((await absent.run('/activate', { tenant: 'test' })).status).toBe(200)
  expect(absent.warn.mock.calls.some(call => String(call[1]).includes('test'))).toBe(true)
})
