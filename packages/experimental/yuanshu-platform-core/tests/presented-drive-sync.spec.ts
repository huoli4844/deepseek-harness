/** 正式交付文件只同步当前员工工作区，失败后可重试且相同内容不重复上传。 */
import { Context } from '@deepseek-ai/cordis'
import { SessionId, SESSION_FORMAT_VERSION } from '@deepseek-ai/dsh-session'
import { createTestSession } from './session-fixture.ts'
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it, vi } from 'vitest'
import { BusinessForms } from '../src/plugins/yuanshu-business-forms/index.ts'
import { WorkRecords } from '../src/plugins/yuanshu-work-records/index.ts'
import { registerPresentedDriveSync } from '../src/presented-drive-sync.ts'

const contexts: Context[] = []
const directories: string[] = []
afterEach(async () => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  for (const ctx of contexts.splice(0)) await ctx.fiber.dispose()
  for (const path of directories.splice(0)) await rm(path, { recursive: true, force: true })
})

async function fixture() {
  const root = await mkdtemp(join(tmpdir(), 'presented-drive-'))
  directories.push(root)
  const cwd = join(root, 'work')
  await mkdir(cwd)
  const inside = join(cwd, '交付.xlsx')
  const outside = join(root, 'outside.xlsx')
  await writeFile(inside, 'workbook')
  await writeFile(outside, 'outside')
  const id = SessionId('presented-drive-test')
  const session = createTestSession(id, [], { version: SESSION_FORMAT_VERSION, id, createdAt: 0, cwd, isSeeded: false })
  const forms = new BusinessForms(new WorkRecords('https://cloud.test'))
  forms.bind({ session, identity: { tenant: 7, user: 8, canWrite: true },
    credential: { authorization: 'Bearer employee', tenant: '7' }, verifiedAt: Date.now() })
  const ctx = new Context()
  contexts.push(ctx)
  registerPresentedDriveSync(ctx, forms, 'https://cloud.test')
  const folders = new Map<string, number>()
  const files = new Map<number, Set<string>>()
  let nextId = 1
  let uploads = 0
  let rejectUpload = false
  vi.stubGlobal('fetch', vi.fn<typeof fetch>(async (input, init) => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url)
    expect(init?.headers).toMatchObject({ authorization: 'Bearer employee', 'X-Active-Tenant': '7' })
    expect(url.searchParams.get('area')).toBe('personal')
    const parent = Number(url.searchParams.get('parent') ?? 0)
    if (url.pathname === '/api/v1/apps/deepseek-harness/drive/entries') {
      const entries = [...folders].filter(([key]) => key.startsWith(`${parent}:`)).map(([key, value]) => ({
        id: value, name: key.slice(key.indexOf(':') + 1), kind: 'folder',
      }))
      entries.push(...[...(files.get(parent) ?? [])].map(name => ({ id: nextId++, name, kind: 'file' })))
      return Response.json({ code: 0, data: { entries, total: entries.length } })
    }
    if (url.pathname === '/api/v1/drive/folders') {
      const name = (JSON.parse(typeof init?.body === 'string' ? init.body : '{}') as { name: string }).name
      const id = nextId++
      folders.set(`${parent}:${name}`, id)
      return Response.json({ code: 0, data: { id } })
    }
    if (url.pathname === '/api/v1/drive/upload') {
      if (rejectUpload) return Response.json({ code: 503 }, { status: 503 })
      const file = (init?.body as FormData).get('file') as File
      files.set(parent, new Set([...(files.get(parent) ?? []), file.name]))
      uploads += 1
      return Response.json({ code: 0, data: {} })
    }
    throw new Error(`Unexpected ${url.pathname}`)
  }))
  const present = (path: string) => {
    ctx.emit('session/event', session, { type: 'deliverables/presented', data: { files: [{ path }] } } as never)
  }
  return { ctx, inside, outside, present, files, get uploads() { return uploads },
    set rejectUpload(value: boolean) { rejectUpload = value } }
}

async function settle() {
  await vi.waitFor(() => { expect(vi.mocked(fetch).mock.calls.length).toBeGreaterThan(0) })
  await new Promise(resolve => setTimeout(resolve, 30))
}

it('当前员工工作区内的交付文件进入个人网盘，重复事件不再上传', async () => {
  const run = await fixture()
  run.present(run.inside)
  await vi.waitFor(() => { expect(run.uploads).toBe(1) })
  expect([...run.files.values()].flatMap(names => [...names])).toEqual([expect.stringMatching(/^交付__[a-f0-9]{16}\.xlsx$/u)])
  run.present(run.inside)
  await settle()
  expect(run.uploads).toBe(1)
})

it('工作区外的文件不向网盘发起请求', async () => {
  const run = await fixture()
  run.present(run.outside)
  await new Promise(resolve => setTimeout(resolve, 30))
  expect(fetch).not.toHaveBeenCalled()
})

it('服务端上传失败后保留待同步文件并在下一轮重试', async () => {
  const run = await fixture()
  run.rejectUpload = true
  run.present(run.inside)
  await vi.waitFor(() => {
    expect(vi.mocked(fetch).mock.calls.some(([input]) =>
      (typeof input === 'string' ? input : input instanceof URL ? input.href : input.url).includes('/upload'))).toBe(true)
  })
  run.rejectUpload = false
  run.present(run.inside)
  await vi.waitFor(() => { expect(run.uploads).toBe(1) })
})
