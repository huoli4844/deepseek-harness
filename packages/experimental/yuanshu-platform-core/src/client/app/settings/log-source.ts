/** 设置页日志数据层：读取宿主每日日志，并把日志文件作为问题反馈附件上传。 */

/** 日志文件摘要。 */
export interface LogFileInfo {
  readonly name: string
  readonly size: number
  readonly updatedAt: string
}

/** 日志目录与可查看文件列表。 */
export interface LogFiles {
  readonly directory: string
  readonly files: readonly LogFileInfo[]
}

/** 单个日志文件内容。 */
export interface LogFileContent extends LogFileInfo {
  readonly content: string
}

/** 日志上传到问题反馈的输入。 */
export interface UploadLogFeedbackInput {
  readonly name: string
  readonly content: string
  readonly description?: string | undefined
}

function headers(): Record<string, string> {
  return {
    authorization: `Bearer ${localStorage.getItem('workbench-client-token') ?? ''}`,
    'X-Active-Tenant': localStorage.getItem('yuanshu-active-tenant') ?? '',
  }
}

function record(value: unknown): Record<string, unknown> | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown> : undefined
}

async function responseJson(response: Response): Promise<Record<string, unknown>> {
  const body: unknown = await response.json().catch(() => undefined)
  const row = record(body)
  if (!response.ok) {
    const message = typeof row?.error === 'string' && row.error.trim() !== '' ? row.error : `请求失败（HTTP ${response.status}）`
    throw new Error(message)
  }
  if (row === undefined) throw new Error('日志服务返回格式无效')
  return row
}

function logFileInfo(value: unknown): LogFileInfo | undefined {
  const row = record(value)
  if (row === undefined || typeof row.name !== 'string' || row.name === '') return undefined
  if (typeof row.size !== 'number' || !Number.isFinite(row.size) || row.size < 0) return undefined
  if (typeof row.updatedAt !== 'string' || !Number.isFinite(Date.parse(row.updatedAt))) return undefined
  return { name: row.name, size: row.size, updatedAt: row.updatedAt }
}

/**
 * 读取宿主当前设备的日志目录与每日日志文件列表。
 * @param signal - 页面生命周期中止信号。
 * @returns 日志目录与按日期倒序排列的日志文件。
 */
export async function fetchLogFiles(signal: AbortSignal): Promise<LogFiles> {
  const response = await fetch('/yuanshu-workbench/logs/files', {
    signal,
    headers: { ...headers(), accept: 'application/json' },
  })
  if (response.status === 404) throw new Error('当前未启用宿主日志文件记录')
  const body = await responseJson(response)
  if (typeof body.directory !== 'string' || !Array.isArray(body.files)) throw new Error('日志列表响应格式无效')
  const files = body.files.map(logFileInfo)
  if (files.some(file => file === undefined)) throw new Error('日志文件条目格式无效')
  return { directory: body.directory, files: files as LogFileInfo[] }
}

/**
 * 读取一个日志文件的完整内容。
 * @param name - 日志文件名。
 * @param signal - 页面生命周期中止信号。
 * @returns 日志文件内容与元数据。
 */
export async function fetchLogFile(name: string, signal: AbortSignal): Promise<LogFileContent> {
  const response = await fetch(`/yuanshu-workbench/logs/file?name=${encodeURIComponent(name)}`, {
    signal,
    headers: { ...headers(), accept: 'application/json' },
  })
  const body = await responseJson(response)
  const info = logFileInfo(body)
  if (info === undefined || typeof body.content !== 'string') throw new Error('日志内容响应格式无效')
  return { ...info, content: body.content }
}

async function uploadAttachment(name: string, content: string, signal: AbortSignal): Promise<Record<string, unknown>> {
  const form = new FormData()
  form.append('file', new File([content], name, { type: 'text/plain' }))
  const response = await fetch('/yuanshu-feedback/upload', { method: 'POST', headers: headers(), body: form, signal })
  const body = await responseJson(response)
  const attachment = record(body.data)
  const fileId = attachment?.file_id
  if (attachment === undefined || typeof fileId !== 'number' || !Number.isSafeInteger(fileId) || fileId < 1) {
    throw new Error('附件上传回执缺少文件记录')
  }
  return attachment
}

/**
 * 把选中的日志文件上传至问题反馈并创建反馈工单。
 * @param input - 日志文件名、完整内容与可选的问题描述。
 * @param signal - 页面生命周期中止信号。
 */
export async function uploadLogToFeedback(input: UploadLogFeedbackInput, signal: AbortSignal): Promise<void> {
  const attachment = await uploadAttachment(input.name, input.content, signal)
  const description = input.description?.trim() || `上传日志文件：${input.name}`
  const response = await fetch('/yuanshu-feedback', {
    method: 'POST',
    headers: { ...headers(), 'content-type': 'application/json' },
    body: JSON.stringify({
      content: description,
      attachments: [attachment],
      page_path: '/settings/logs',
      page_title: '日志信息',
    }),
    signal,
  })
  const body = await responseJson(response)
  if (record(body.data)?.submitted !== true) throw new Error('反馈提交回执无效，请核实提交结果')
}
