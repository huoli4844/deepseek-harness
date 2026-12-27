/** 问题反馈后台数据层：代理员工请求并校验上传回执；不依赖客户端界面。 */

/** 后台已接收的附件记录。 */
export interface FeedbackAttachment {
  readonly file_id: number
  readonly name: string
  readonly mime_type: string
  readonly size: number
  readonly url: string
}

/** 后台请求上下文。 */
export interface FeedbackAuth {
  readonly api: string
  readonly authorization: string
  readonly tenant?: string | undefined
}

/** 反馈请求错误。 */
export class FeedbackError extends Error {
  constructor(readonly status: number, message: string) { super(message) }
}

function headers(auth: FeedbackAuth): Record<string, string> {
  return {
    authorization: auth.authorization,
    ...(auth.tenant ? { 'X-Active-Tenant': auth.tenant } : {}),
  }
}

async function readData(response: Response): Promise<unknown> {
  const body: unknown = await response.json().catch(() => undefined)
  const record = typeof body === 'object' && body !== null ? body as Record<string, unknown> : undefined
  if (!response.ok || record?.code !== 200) {
    const message = typeof record?.message === 'string' ? record.message : '反馈服务暂时不可用'
    throw new FeedbackError(response.ok ? 502 : response.status, message)
  }
  return record.data
}

/** 上传截图、视频或日志文件并返回可用于提交反馈的真实附件记录。 */
export async function uploadFeedbackFile(auth: FeedbackAuth, file: Blob, name: string): Promise<FeedbackAttachment> {
  const form = new FormData()
  form.append('file', file, name)
  const response = await fetch(new URL('/api/v1/ai/feedback/upload', auth.api), {
    method: 'POST', headers: headers(auth), body: form, redirect: 'error', signal: AbortSignal.timeout(120_000),
  })
  const data = await readData(response)
  if (typeof data !== 'object' || data === null) throw new FeedbackError(502, '附件上传回执缺少文件记录')
  const row = data as Record<string, unknown>
  const id = row.file_id ?? row.fileId ?? row.id
  if (typeof id !== 'number' || !Number.isSafeInteger(id) || id < 1) {
    throw new FeedbackError(502, '附件上传回执缺少有效文件标识')
  }
  return {
    file_id: id,
    name: typeof row.name === 'string' ? row.name : name,
    mime_type: typeof row.mime_type === 'string' ? row.mime_type : file.type,
    size: typeof row.size === 'number' ? row.size : file.size,
    url: typeof row.url === 'string' ? row.url : '',
  }
}

/** 提交工作台问题反馈；后台成功回执后才返回。 */
export async function createFeedback(auth: FeedbackAuth, content: string,
  attachments: readonly FeedbackAttachment[], pagePath = '', pageTitle = ''): Promise<void> {
  const response = await fetch(new URL('/api/v1/ai/feedback', auth.api), {
    method: 'POST', headers: { ...headers(auth), 'content-type': 'application/json' },
    body: JSON.stringify({ content, issue_type: 'dsh_workbench', attachments, page_path: pagePath, page_title: pageTitle }),
    redirect: 'error', signal: AbortSignal.timeout(30_000),
  })
  await readData(response)
}
