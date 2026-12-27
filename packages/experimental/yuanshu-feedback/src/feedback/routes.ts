/** 问题反馈同源路由：校验员工身份与附件大小；不依赖浏览器界面。 */
import type { Context } from '@deepseek-ai/cordis'
import { createFeedback, FeedbackError, uploadFeedbackFile } from './source.ts'
import { isFeedbackFileType } from './file-policy.ts'

const BASE = '/yuanshu-feedback'
const MAX_FILE_BYTES = 50 * 1024 * 1024

/** 注册反馈上传和提交路由。 */
export function registerFeedbackRoutes(scope: Context, api: string): void {
  scope.effect(() => scope.webServer.register({
    kind: 'prefix', path: BASE, auth: 'required',
    async handler(req, res) {
      const send = (status: number, payload: object): void => {
        res.writeHead(status, { 'cache-control': 'no-store', 'content-type': 'application/json' })
        res.end(JSON.stringify(payload))
      }
      const authorization = req.headers.authorization
      if (authorization === undefined || !/^Bearer [^\s]+$/u.test(authorization)) { send(401, { error: '请重新登录' }); return }
      if (req.method !== 'POST' || req.headers['sec-fetch-site'] !== 'same-origin') {
        send(403, { error: '请求来源无效' }); return
      }
      const tenant = req.headers['x-active-tenant']
      const auth = { api, authorization, tenant: typeof tenant === 'string' ? tenant : undefined }
      const path = new URL(req.url ?? '/', 'http://localhost').pathname
      try {
        if (path === `${BASE}/upload`) {
          const contentType = req.headers['content-type'] ?? ''
          if (typeof contentType !== 'string' || !contentType.startsWith('multipart/form-data;')) {
            send(415, { error: '请上传截图、视频或日志文件' }); return
          }
          const chunks: Buffer[] = []
          let size = 0
          for await (const chunk of req) {
            const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as Uint8Array)
            size += bytes.byteLength
            if (size > MAX_FILE_BYTES + 1024 * 1024) { send(413, { error: '附件大小超过限制' }); return }
            chunks.push(bytes)
          }
          const request = new Request('http://localhost/upload', {
            method: 'POST', headers: { 'content-type': contentType }, body: Buffer.concat(chunks),
          })
          const form = await request.formData()
          const file = form.get('file')
          if (!(file instanceof File) || !isFeedbackFileType(file.name, file.type)
            || file.size > MAX_FILE_BYTES) { send(400, { error: '请选择有效的截图、视频或日志文件' }); return }
          send(200, { data: await uploadFeedbackFile(auth, file, file.name) })
          return
        }
        if (path === BASE) {
          const chunks: Buffer[] = []
          let size = 0
          for await (const chunk of req) {
            const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as Uint8Array)
            size += bytes.byteLength
            if (size > 64 * 1024) { send(413, { error: '反馈内容过长' }); return }
            chunks.push(bytes)
          }
          const body: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'))
          const row = typeof body === 'object' && body !== null ? body as Record<string, unknown> : {}
          const content = typeof row.content === 'string' ? row.content.trim() : ''
          if (!content) { send(400, { error: '请填写问题描述' }); return }
          const attachments = row.attachments
          if (!Array.isArray(attachments) || attachments.length > 10 || !attachments.every((item: unknown) => {
            if (typeof item !== 'object' || item === null) return false
            const id = (item as { file_id?: unknown }).file_id
            return typeof id === 'number' && Number.isSafeInteger(id) && id > 0
          })) {
            send(400, { error: '附件记录无效' }); return
          }
          const pagePath = typeof row.page_path === 'string' ? row.page_path.slice(0, 200) : ''
          const pageTitle = typeof row.page_title === 'string' ? row.page_title.slice(0, 200) : ''
          await createFeedback(auth, content, attachments, pagePath, pageTitle)
          send(200, { data: { submitted: true } })
          return
        }
        send(404, { error: '未找到反馈接口' })
      } catch (error) {
        if (error instanceof FeedbackError) { send(error.status, { error: error.message }); return }
        scope.logger.warn(`yuanshu: feedback failed: ${error instanceof Error ? error.message : String(error)}`)
        send(502, { error: '提交反馈失败，请稍后重试' })
      }
    },
  }), 'yuanshu: feedback routes')
}
