/** 智能体包后台数据层：按当前员工身份读取目录、下载版本与上传本地包；不依赖界面。 */
import { createHash, randomUUID } from 'node:crypto'

/** 后台智能体摘要。 */
export interface AgentPackageSummary {
  readonly code: string
  readonly name: string
  readonly description: string
  readonly versions?: readonly string[]
  readonly latestVersion?: string
  readonly status?: string
}

/** 当前员工的后台请求上下文。 */
export interface AgentStoreAuth {
  readonly api: string
  readonly authorization: string
  readonly tenant?: string | undefined
}

/** 智能体包请求失败。 */
export class AgentStoreError extends Error {
  constructor(readonly status: number, message: string) { super(message) }
}

const BASE = '/api/v1/apps/deepseek-harness/agents'

function headers(auth: AgentStoreAuth, accept = 'application/json'): Record<string, string> {
  return {
    authorization: auth.authorization,
    accept,
    ...(auth.tenant === undefined || auth.tenant === '' ? {} : { 'X-Active-Tenant': auth.tenant }),
  }
}

function unwrap(body: unknown): unknown {
  if (typeof body !== 'object' || body === null) throw new AgentStoreError(502, '后台智能体响应格式不正确')
  const record = body as Record<string, unknown>
  if (typeof record.code === 'number' && record.code !== 200) {
    throw new AgentStoreError(record.code >= 400 ? record.code : 502, typeof record.message === 'string' ? record.message : '后台智能体请求失败')
  }
  return record.data
}

async function jsonResponse(response: Response): Promise<unknown> {
  const body: unknown = await response.json().catch(() => undefined)
  if (!response.ok) {
    if (response.status === 401) throw new AgentStoreError(401, '登录状态已失效，请重新登录后重试')
    const message = typeof body === 'object' && body !== null ? (body as { message?: unknown }).message : undefined
    throw new AgentStoreError(response.status, typeof message === 'string' ? message : `智能体请求失败（HTTP ${response.status}）`)
  }
  return unwrap(body)
}

/** 逐页读取后台智能体目录，避免只显示第一页。 */
export async function listAgentPackages(auth: AgentStoreAuth): Promise<AgentPackageSummary[]> {
  const result: AgentPackageSummary[] = []
  for (let page = 1; page <= 100; page += 1) {
    const url = new URL(BASE, auth.api)
    url.searchParams.set('page', String(page))
    url.searchParams.set('page_size', '100')
    const response = await fetch(url, { headers: headers(auth), redirect: 'error', signal: AbortSignal.timeout(20_000) })
    const data = await jsonResponse(response)
    if (typeof data !== 'object' || data === null || !Array.isArray((data as { items?: unknown }).items)) {
      throw new AgentStoreError(502, '后台智能体清单响应格式不正确')
    }
    const pageData = data as { items: unknown[]; total?: unknown }
    for (const item of pageData.items) {
      if (typeof item !== 'object' || item === null) continue
      const row = item as Record<string, unknown>
      if (typeof row.code !== 'string' || typeof row.name !== 'string') continue
      result.push({
        code: row.code,
        name: row.name,
        description: typeof row.description === 'string' ? row.description : '',
        ...(typeof row.latest_version === 'string' && row.latest_version.trim() !== ''
          ? { latestVersion: row.latest_version }
          : { versions: await listPackageVersions(auth, row.code) }),
        ...(typeof row.status === 'string' ? { status: row.status } : {}),
      })
    }
    if (pageData.items.length < 100 || (typeof pageData.total === 'number' && result.length >= pageData.total)) return result
  }
  throw new AgentStoreError(502, '后台智能体清单超过可读取范围')
}

/** 未发布包没有 latest_version，需从明细读取已上传且未撤回的版本。 */
async function listPackageVersions(auth: AgentStoreAuth, code: string): Promise<string[]> {
  const response = await fetch(new URL(`${BASE}/${encodeURIComponent(code)}`, auth.api), {
    headers: headers(auth), redirect: 'error', signal: AbortSignal.timeout(20_000),
  })
  const data = await jsonResponse(response)
  if (typeof data !== 'object' || data === null || !('versions' in data) || !Array.isArray(data.versions)) {
    throw new AgentStoreError(502, '后台智能体版本响应格式不正确')
  }
  return data.versions.flatMap((row: unknown) => {
    if (typeof row !== 'object' || row === null || !('version' in row) || typeof row.version !== 'string'
      || row.version.trim() === '' || !('status' in row) || !['uploaded', 'published'].includes(String(row.status))) return []
    return [row.version]
  })
}

/** 从后台下载指定版本的 ZIP 文件。 */
export async function downloadAgentPackage(auth: AgentStoreAuth, code: string, version: string): Promise<Uint8Array> {
  const path = `${BASE}/${encodeURIComponent(code)}/versions/${encodeURIComponent(version)}/download`
  const response = await fetch(new URL(path, auth.api), {
    headers: headers(auth, 'application/zip'), redirect: 'error', signal: AbortSignal.timeout(60_000),
  })
  if (!response.ok) { await jsonResponse(response); throw new AgentStoreError(502, '下载智能体失败') }
  const bytes = new Uint8Array(await response.arrayBuffer())
  if (bytes.byteLength > 50 * 1024 * 1024) throw new AgentStoreError(413, '智能体包超过 50MB')
  if (bytes[0] !== 0x50 || bytes[1] !== 0x4b) throw new AgentStoreError(502, '后台未返回有效的智能体包')
  const checksum = response.headers.get('X-Checksum-SHA256')
  if (checksum !== null && /^[a-f0-9]{64}$/iu.test(checksum)) {
    const actual = createHash('sha256').update(bytes).digest('hex')
    if (actual.toLowerCase() !== checksum.toLowerCase()) throw new AgentStoreError(502, '智能体包校验失败')
  }
  return bytes
}

/** 登记智能体元信息后上传一个本地版本包。 */
export async function uploadAgentPackage(auth: AgentStoreAuth, meta: {
  readonly code: string
  readonly name: string
  readonly description: string
  readonly version: string
  readonly manifest: string
  readonly archive: Uint8Array
}): Promise<void> {
  const checksum = createHash('sha256').update(meta.archive).digest('hex')
  const existing = await fetch(new URL(`${BASE}/${encodeURIComponent(meta.code)}`, auth.api), {
    headers: headers(auth), redirect: 'error', signal: AbortSignal.timeout(20_000),
  })
  if (existing.status === 404) {
    const register = await fetch(new URL(BASE, auth.api), {
      method: 'POST', headers: { ...headers(auth), 'content-type': 'application/json' },
      body: JSON.stringify({ code: meta.code, name: meta.name, description: meta.description }),
      redirect: 'error', signal: AbortSignal.timeout(20_000),
    })
    await jsonResponse(register)
  } else {
    const data = await jsonResponse(existing)
    if (typeof data === 'object' && data !== null) {
      const versions: unknown = (data as { versions?: unknown }).versions
      if (Array.isArray(versions)) {
        const current: unknown = versions.find((item: unknown) => typeof item === 'object' && item !== null
          && (item as { version?: unknown }).version === meta.version)
        if (typeof current === 'object' && current !== null) {
          const uploadedChecksum = (current as { checksum?: unknown }).checksum
          if (typeof uploadedChecksum === 'string') {
            if (uploadedChecksum.toLowerCase() === checksum) return
            throw new AgentStoreError(409, '后台已有同版本但内容不同的智能体包')
          }
        }
      }
    }
  }
  const boundary = `----dsh${randomUUID()}`
  const field = (name: string, value: string) => Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`)
  const archiveHead = Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="package"; filename="${meta.code}.zip"\r\nContent-Type: application/zip\r\n\r\n`)
  const body = Buffer.concat([field('manifest', meta.manifest), archiveHead, Buffer.from(meta.archive), Buffer.from(`\r\n--${boundary}--\r\n`)])
  const response = await fetch(new URL(`${BASE}/${encodeURIComponent(meta.code)}/versions`, auth.api), {
    method: 'POST', headers: { ...headers(auth), 'content-type': `multipart/form-data; boundary=${boundary}`,
      'X-Checksum-SHA256': checksum },
    body, redirect: 'error', signal: AbortSignal.timeout(60_000),
  })
  await jsonResponse(response)
}
