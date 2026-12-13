/** 智能体包接口与本机目录的关键边界测试。 */
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { unzipSync } from 'fflate'
import { afterEach, expect, it, vi } from 'vitest'
import { listAgentPackages, downloadAgentPackage, uploadAgentPackage, AgentStoreError } from '../src/agent-store/source.ts'
import { listLocalAgentPackages, packageLocalAgent, uninstallLocalAgent } from '../src/agent-store/local.ts'
import { packagePreset } from '../src/agent-store/preset-package.ts'

afterEach(() => { vi.unstubAllGlobals() })

it('后台智能体清单按分页读取，保留版本用于下载', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ code: 200, data: {
    items: [{ code: 'agent-a', name: '分析助手', description: '测试', latest_version: '1.0.0', status: 'published' }],
    total: 1, page: 1, page_size: 100,
  } })))
  const rows = await listAgentPackages({ api: 'https://backend.test', authorization: 'Bearer test' })
  expect(rows).toEqual([{ code: 'agent-a', name: '分析助手', description: '测试', latestVersion: '1.0.0', status: 'published' }])
})

it('下载收到非 ZIP 内容时拒绝，避免保存错误响应为智能体包', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response('invalid', { status: 200 })))
  await expect(downloadAgentPackage({ api: 'https://backend.test', authorization: 'Bearer test' }, 'agent-a', '1.0.0'))
    .rejects.toBeInstanceOf(AgentStoreError)
})

it('上传智能体先登记元信息，再以 multipart 提交包与 manifest', async () => {
  const requests: { url: string; contentType: string; body: string }[] = []
  vi.stubGlobal('fetch', vi.fn(async (url: URL, options: RequestInit) => {
    const head = options.headers as Record<string, string>
    const body = typeof options.body === 'string' ? options.body
      : options.body instanceof Uint8Array ? Buffer.from(options.body).toString('utf8') : ''
    requests.push({ url: String(url), contentType: head['content-type'] ?? '', body })
    return String(url).endsWith('/agent-a') ? Response.json({ code: 404, message: '不存在' }, { status: 404 })
      : Response.json({ code: 200, data: {} })
  }))
  await uploadAgentPackage({ api: 'https://backend.test', authorization: 'Bearer test' }, {
    code: 'agent-a', name: '分析助手', description: '', version: '1.0.0',
    manifest: '{"code":"agent-a","version":"1.0.0","entrypoint":"preset.yaml"}',
    archive: new Uint8Array([0x50, 0x4b, 0x03, 0x04]),
  })
  expect(requests.map(row => row.url)).toEqual([
    'https://backend.test/api/v1/apps/deepseek-harness/agents/agent-a',
    'https://backend.test/api/v1/apps/deepseek-harness/agents',
    'https://backend.test/api/v1/apps/deepseek-harness/agents/agent-a/versions',
  ])
  expect(requests[2]?.contentType).toContain('multipart/form-data')
  expect(requests[2]?.body).toContain('name="manifest"')
  expect(requests[2]?.body).toContain('name="package"')
})

it('后台已有同编码智能体时直接上传新版本', async () => {
  const urls: string[] = []
  vi.stubGlobal('fetch', vi.fn(async (url: URL) => {
    urls.push(String(url))
    return Response.json({ code: 200, data: {} })
  }))
  await uploadAgentPackage({ api: 'https://backend.test', authorization: 'Bearer test' }, {
    code: 'agent-a', name: '分析助手', description: '', version: '1.0.1',
    manifest: '{"code":"agent-a","version":"1.0.1","entrypoint":"preset.yaml"}',
    archive: new Uint8Array([0x50, 0x4b, 0x03, 0x04]),
  })
  expect(urls).toEqual([
    'https://backend.test/api/v1/apps/deepseek-harness/agents/agent-a',
    'https://backend.test/api/v1/apps/deepseek-harness/agents/agent-a/versions',
  ])
})

it('同版本且校验和一致时重复上传直接完成', async () => {
  const archive = new Uint8Array([0x50, 0x4b, 0x03, 0x04])
  const checksum = createHash('sha256').update(archive).digest('hex')
  const fetchMock = vi.fn(async () => Response.json({ code: 200, data: {
    versions: [{ version: '1.0.1', checksum }],
  } }))
  vi.stubGlobal('fetch', fetchMock)
  await uploadAgentPackage({ api: 'https://backend.test', authorization: 'Bearer test' }, {
    code: 'agent-a', name: '分析助手', description: '', version: '1.0.1',
    manifest: '{"code":"agent-a","version":"1.0.1","entrypoint":"preset.yaml"}', archive,
  })
  expect(fetchMock).toHaveBeenCalledTimes(1)
})

it('本机智能体只打包有效 manifest 对应的目录，卸载后文件消失', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dsh-agents-'))
  try {
    const dir = join(root, 'agent-a')
    await mkdir(dir)
    await writeFile(join(dir, 'manifest.json'), JSON.stringify({ code: 'agent-a', name: '分析助手', version: '1.0.0', entrypoint: 'preset.yaml' }))
    await writeFile(join(dir, 'preset.yaml'), 'plugins: []')
    expect(await listLocalAgentPackages(root)).toEqual([{ code: 'agent-a', name: '分析助手', description: '', version: '1.0.0' }])
    const bundle = await packageLocalAgent(root, 'agent-a')
    expect(Object.keys(unzipSync(bundle.archive)).sort()).toEqual(['manifest.json', 'preset.yaml'])
    await uninstallLocalAgent(root, 'agent-a')
    await expect(readFile(join(dir, 'manifest.json'))).rejects.toThrow()
  } finally { await rm(root, { recursive: true, force: true }) }
})

it('宿主预设生成带入口和一致 manifest 的可复现 ZIP', () => {
  const document = { agentPreset: 'yuanshu-hr-analysis', name: '人力分析', content: '- id: persona\n  name: example\n' }
  const first = packagePreset(document, 'yuanshu-hr-analysis')
  const second = packagePreset(document, 'yuanshu-hr-analysis')
  const files = unzipSync(first.archive)
  expect(first.version).toBe(second.version)
  expect(first.archive).toEqual(second.archive)
  expect(JSON.parse(new TextDecoder().decode(files['manifest.json']))).toMatchObject({
    code: 'yuanshu-hr-analysis', version: first.version, entrypoint: 'preset.patch.yml',
  })
  expect(new TextDecoder().decode(files['preset.patch.yml'])).toContain('plugins:\n          - id: persona')
})


it('未发布智能体从明细读取可下载版本，排除已撤回版本', async () => {
  const fetchMock = vi.fn(async (url: URL) => Response.json({ code: 200, data: String(url).includes('?')
    ? { items: [{ code: 'agent-a', name: '助手', latest_version: null }], total: 1 }
    : { versions: [{ version: 'v1', status: 'uploaded' }, { version: 'v2', status: 'withdrawn' }] },
  }))
  vi.stubGlobal('fetch', fetchMock)
  const rows = await listAgentPackages({ api: 'https://backend.test', authorization: 'Bearer test' })
  expect(rows[0]?.versions).toEqual(['v1'])
  expect(fetchMock).toHaveBeenCalledTimes(2)
})
