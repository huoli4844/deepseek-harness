/** 项目文档云端数据源；固定授权资源路径、限制字节数，禁止模型指定任意 URL。 */
import { createHash } from 'node:crypto'
import type { Credential } from '../yuanshu-work-records/index.ts'
import { DocumentError, identifier, property, type DocumentOption, type TemplateInfo } from '../../business-forms/project-document-model.ts'
import { inspectDocx } from './docx.ts'

/** 使用真实员工凭证的数据源；测试可注入请求实现。 */
export class ProjectDocumentSource {
  constructor(private readonly api: string, private readonly transport: typeof fetch = fetch,
    private readonly authorize?: (path: string, method: string, credential: Credential) => Promise<void>) {}

  private async request(path: string, credential: Credential, signal: AbortSignal, init: RequestInit = {}): Promise<Response> {
    await this.authorize?.(path.split('?')[0] ?? path, init.method ?? 'GET', credential)
    const headers = new Headers(init.headers)
    headers.set('authorization', credential.authorization)
    headers.set('X-Active-Tenant', credential.tenant)
    const response = await this.transport(`${this.api.replace(/\/+$/u, '')}${path}`, {
      ...init, redirect: 'error', signal,
      headers,
    })
    if (!response.ok) throw new DocumentError(response.status < 500 ? response.status : 502,
      response.status === 401 || response.status === 403 ? 'access' : response.status >= 500 ? 'uncertain' : 'rejected')
    return response
  }

  private async json(path: string, credential: Credential, signal: AbortSignal, init: RequestInit = {}): Promise<unknown> {
    const response = await this.request(path, credential, signal, init)
    const raw: unknown = await response.json()
    const code = property(raw, 'code')
    if ((code !== undefined && ![0, 200, 201].includes(Number(code))) || property(raw, 'success') === false) {
      const status = Number(code)
      throw new DocumentError(status >= 400 && status < 500 ? status : 502, 'rejected')
    }
    return property(raw, 'data') ?? raw
  }

  /** 分页查询知识库，不把第一页当作全部集合。 */
  async collections(credential: Credential, signal: AbortSignal): Promise<readonly DocumentOption[]> {
    const result: DocumentOption[] = []
    for (let page = 1; page <= 20; page++) {
      const data = await this.json(`/api/v1/apps/deepseek-harness/knowledge-bases/collections?page=${page}&page_size=100`, credential, signal)
      const rows = property(data, 'list')
      if (!Array.isArray(rows)) throw new DocumentError(502, 'response')
      result.push(...rows.map(row => ({ id: identifier(property(row, 'id')), name: text(property(row, 'name')) })))
      if (rows.length < 100 || result.length >= Number(property(data, 'total'))) return result
    }
    throw new DocumentError(422, 'large')
  }

  /** 按集合与关键字查询模板候选，返回分页信息；只展示 DOCX，不推断它一定是模板。 */
  async templates(credential: Credential, collection: string, keyword: string, page: number, signal: AbortSignal) {
    const params = new URLSearchParams({ collection_id: identifier(collection), keyword: keyword.slice(0, 200), page: String(page), page_size: '20' })
    const data = await this.json(`/api/v1/apps/deepseek-harness/knowledge-bases/documents?${params}`, credential, signal)
    const rows = property(data, 'list')
    if (!Array.isArray(rows)) throw new DocumentError(502, 'response')
    return { page, total: property(data, 'total'), templates: rows.filter(row => /\.docx$/iu.test(text(property(row, 'original_name') ?? property(row, 'title'))))
      .map(row => ({ id: identifier(property(row, 'id')), name: text(property(row, 'title') ?? property(row, 'original_name')) })) }
  }

  /** 每次读取原始模板均由后台核验文件权限，并固定内容摘要防止版本漂移。 */
  async template(credential: Credential, documentId: string, signal: AbortSignal): Promise<{
    readonly info: TemplateInfo
    readonly bytes: Uint8Array
  }> {
    const data = await this.json(`/api/v1/apps/deepseek-harness/knowledge-bases/documents/${identifier(documentId)}`, credential, signal)
    const document = property(data, 'document') ?? data
    const fileId = identifier(property(document, 'file_id'))
    const name = text(property(document, 'original_name') ?? property(document, 'title'))
    if (!/\.docx$/iu.test(name)) throw new DocumentError(422, 'template')
    const response = await this.request(`/api/v1/apps/deepseek-harness/files/${fileId}/preview`, credential, signal)
    const bytes = await boundedBytes(response)
    const parsed = inspectDocx(bytes)
    return { bytes, info: { documentId: identifier(documentId), fileId, name,
      hash: createHash('sha256').update(bytes).digest('hex'), ...parsed } }
  }

  /** 查询真实项目详情，不把模型生成的文字冒充项目主数据。 */
  async project(credential: Credential, code: string, signal: AbortSignal): Promise<unknown> {
    const data = await this.json(`/api/v1/apps/shaoshi/projects/${identifier(code)}`, credential, signal)
    return property(data, 'project') ?? data
  }

  /** 人工确认后上传生成文件；回执必须包含正整数文件标识。 */
  async upload(credential: Credential, name: string, bytes: Uint8Array, signal: AbortSignal): Promise<string> {
    const form = new FormData()
    form.append('file', new Blob([new Uint8Array(bytes)], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }), name)
    const data = await this.json('/api/v1/files/upload', credential, signal, { method: 'POST', body: form })
    const id = receiptId(property(data, 'id'))
    if (!Number.isSafeInteger(Number(id)) || Number(id) <= 0) throw new DocumentError(502, 'response')
    return id
  }

  /** 已上传文件归档到选定知识库；失败重试复用已有文件标识。 */
  async ingest(credential: Credential, fileId: string, name: string, collection: string,
    directory: string, signal: AbortSignal): Promise<string> {
    const numeric = Number(collection)
    if (!Number.isSafeInteger(numeric) || numeric <= 0) throw new DocumentError(400, 'invalid')
    const data = await this.json('/api/v1/knowledge-bases/documents/ingest', credential, signal, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ collection_id: numeric, file_id: Number(fileId), title: name, directory_path: directory }),
    })
    return receiptId(property(property(data, 'document') ?? data, 'id'))
  }
}

async function boundedBytes(response: Response): Promise<Uint8Array> {
  const reader = response.body?.getReader(), chunks: Uint8Array[] = []
  let size = 0
  if (!reader) throw new DocumentError(502, 'response')
  try {
    for (;;) {
      const value = await reader.read()
      if (value.done) break
      size += value.value.length
      if (size > 8 * 1024 * 1024) throw new DocumentError(413, 'large')
      chunks.push(value.value)
    }
  } finally { await reader.cancel(); reader.releaseLock() }
  const bytes = new Uint8Array(size)
  let offset = 0
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length }
  return bytes
}

function text(value: unknown): string { return typeof value === 'string' ? value : '' }

function receiptId(value: unknown): string {
  try { return identifier(value) } catch { throw new DocumentError(502, 'response') }
}
