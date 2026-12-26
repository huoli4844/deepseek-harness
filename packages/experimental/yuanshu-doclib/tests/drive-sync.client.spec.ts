/** 工作区产物只进入个人空间，重复扫描不重复上传。 */
import { afterEach, expect, it, vi } from 'vitest'
import type { WorkspaceFilesRemote } from '../src/client/workspace-source.ts'
import { syncWorkspaceOutputs } from '../src/client/drive/sync.ts'

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })

it('递归同步所有工作区文件，内容更新产生新版本且重复扫描不再上传', async () => {
  const folders = new Map<string, number>()
  const files = new Map<number, Set<string>>()
  let nextId = 1
  let uploads = 0
  let reads = 0
  let changed = false
  let sourceVersion = 'v1'
  let unstable = false
  let renameCount = 0
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => key === 'workbench-client-token' ? 'test-token' : 'tenant-1',
  })
  vi.stubGlobal('fetch', vi.fn<typeof fetch>(async (input, init) => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url, 'http://localhost')
    if (url.pathname.endsWith('/workspace/download')) {
      reads += 1
      expect(url.searchParams.get('path')).not.toMatch(/^\//u)
      const path = url.searchParams.get('path')
      if (path === 'src/index.ts' && unstable) sourceVersion = 'v3'
      return new Response(new Blob([path === 'src/index.ts' && changed ? 'updated bytes' : 'report bytes']))
    }
    const parent = Number(url.searchParams.get('parent') ?? 0)
    if (url.pathname.endsWith('/drive/entries')) {
      const entries = [...folders].filter(([key]) => key.startsWith(`${parent}:`)).map(([key, id]) => ({
        id, name: key.slice(key.indexOf(':') + 1), kind: 'folder', size_bytes: 0,
      }))
      entries.push(...[...(files.get(parent) ?? [])].map(name => ({ id: ++nextId, name, kind: 'file', size_bytes: 12 })))
      return Response.json({ code: 0, data: { entries, path: [], total: entries.length } })
    }
    if (url.pathname.endsWith('/drive/folders')) {
      const name = (JSON.parse(typeof init?.body === 'string' ? init.body : '{}') as { name: string }).name
      const id = nextId++
      folders.set(`${parent}:${name}`, id)
      return Response.json({ code: 0, data: { id, name, kind: 'folder', size_bytes: 0 } })
    }
    if (init?.method === 'PATCH' && /\/drive\/entries\/\d+$/u.test(url.pathname)) {
      const id = Number(url.pathname.slice(url.pathname.lastIndexOf('/') + 1))
      const name = (JSON.parse(typeof init.body === 'string' ? init.body : '{}') as { name: string }).name
      const previous = [...folders].find(([, value]) => value === id)
      if (previous === undefined) return Response.json({ code: 404 }, { status: 404 })
      folders.delete(previous[0])
      folders.set(`${previous[0].split(':')[0]}:${name}`, id)
      renameCount += 1
      return Response.json({ code: 0, data: { id, name } })
    }
    if (url.pathname.endsWith('/drive/upload')) {
      const body = init?.body as FormData
      const file = body.get('file') as File
      files.set(parent, new Set([...(files.get(parent) ?? []), file.name]))
      uploads += 1
      return Response.json({ code: 0, data: {} })
    }
    throw new Error(`Unexpected ${url.pathname}`)
  }))
  const remote = { workspaceFiles: { stat: vi.fn(async (_session: unknown, { path }: { path: string }) => ({
    ok: true, value: { version: path === '/work/src/index.ts' ? sourceVersion : 'v1' },
  })), list: vi.fn(async (_session: unknown, { path }: { path: string }) => ({
    ok: true, value: { entries: path === '/work' ? [
      { name: 'outputs', type: 'directory' }, { name: '成果文件', type: 'directory' },
      { name: 'src', type: 'directory' }, { name: '.git', type: 'directory' },
      { name: '交付文件.xlsx', type: 'file', size: 12 }, { name: 'package.json', type: 'file', size: 12 },
    ] : [{ name: path === '/work/src' ? 'index.ts' : 'report.xlsx', type: 'file', size: 12 }], truncated: false },
  })) } } as unknown as WorkspaceFilesRemote
  const target = { root: '/work', sessionId: 'session-1', title: '原工作区' }
  const watched: string[] = []
  const versions = new Map<string, string>()
  expect(await syncWorkspaceOutputs(remote, target, new AbortController().signal, (path) => { watched.push(path) }, versions)).toBe(5)
  expect(await syncWorkspaceOutputs(remote, target, new AbortController().signal, undefined, versions)).toBe(0)
  expect(reads).toBe(5)
  changed = true
  sourceVersion = 'v2'
  unstable = true
  expect(await syncWorkspaceOutputs(remote, target, new AbortController().signal, undefined, versions)).toBe(0)
  expect(reads).toBe(6)
  unstable = false
  expect(await syncWorkspaceOutputs(remote, target, new AbortController().signal, undefined, versions)).toBe(1)
  expect(reads).toBe(7)
  expect(uploads).toBe(6)
  expect(watched).toEqual(['/work', '/work/outputs', '/work/成果文件', '/work/src'])
  expect(remote.workspaceFiles.list).not.toHaveBeenCalledWith('session-1', { path: '/work/.git' }, expect.anything())
  expect(remote.workspaceFiles.stat).toHaveBeenCalledWith('session-1', { path: '/work/src/index.ts' }, expect.anything())
  const sourceFolder = [...folders].find(([key]) => key.endsWith(':src'))?.[1]
  expect(sourceFolder).toBeDefined()
  expect(files.get(sourceFolder ?? -1)?.size).toBe(2)
  expect(await syncWorkspaceOutputs(remote, { ...target, title: '新工作区' },
    new AbortController().signal, undefined, versions)).toBe(0)
  expect(renameCount).toBe(1)
  expect([...folders.keys()]).toContainEqual(expect.stringMatching(/:新工作区-[0-9a-f]{8}$/u))
  expect([...folders.keys()]).not.toContainEqual(expect.stringMatching(/:原工作区-[0-9a-f]{8}$/u))
  expect(uploads).toBe(6)
})

it('目录列表截断时明确失败，避免误报全部文件已同步', async () => {
  const remote = { workspaceFiles: { list: vi.fn(async () => ({ ok: true, value: {
    entries: [{ name: 'a.txt', type: 'file', size: 1 }], truncated: true,
  } })) } } as unknown as WorkspaceFilesRemote
  await expect(syncWorkspaceOutputs(remote, { root: '/work', sessionId: 'session-1' },
    new AbortController().signal)).rejects.toThrow('截断')
})
