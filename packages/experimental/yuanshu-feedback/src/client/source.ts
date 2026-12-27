/** 问题反馈客户端数据层：调用同源宿主路由；不依赖 React 和展示文案。 */
import type { FeedbackAttachment } from './model.ts'

function headers(): Record<string, string> {
  return {
    authorization: `Bearer ${localStorage.getItem('workbench-client-token') ?? ''}`,
    'X-Active-Tenant': localStorage.getItem('yuanshu-active-tenant') ?? '',
  }
}

async function data(response: Response): Promise<unknown> {
  const body: unknown = await response.json().catch(() => undefined)
  if (!response.ok) {
    const error = typeof body === 'object' && body !== null ? (body as { error?: unknown }).error : undefined
    throw new Error(typeof error === 'string' ? error : `HTTP ${response.status}`)
  }
  return typeof body === 'object' && body !== null ? (body as { data?: unknown }).data : undefined
}

/** 上传一份截图、视频或日志文件，检查宿主返回的文件标识。 */
export async function uploadFeedbackFile(file: File): Promise<FeedbackAttachment> {
  const form = new FormData()
  form.append('file', file)
  const value = await data(await fetch('/yuanshu-feedback/upload', {
    method: 'POST', headers: headers(), body: form,
  }))
  if (typeof value !== 'object' || value === null ||
    !Number.isSafeInteger((value as { file_id?: unknown }).file_id)) throw new Error('invalid upload receipt')
  return value as FeedbackAttachment
}

/** 提交问题描述和已上传附件。 */
export async function submitFeedback(content: string, attachments: readonly FeedbackAttachment[],
  pagePath: string, pageTitle: string): Promise<void> {
  const receipt = await data(await fetch('/yuanshu-feedback', {
    method: 'POST', headers: { ...headers(), 'content-type': 'application/json' },
    body: JSON.stringify({ content, attachments, page_path: pagePath, page_title: pageTitle }),
  }))
  if (typeof receipt !== 'object' || receipt === null || !('submitted' in receipt) || receipt.submitted !== true) {
    throw new Error('反馈提交回执无效，请核实提交结果')
  }
}
