/** 航宇专属待办 HTTP 投影；路由只访问航宇自己的磁盘清单。 */
import type { IncomingMessage } from 'node:http'
import type { Context } from '@deepseek-ai/cordis'
import { localizeDemoTodoItem, localizeDemoTodoItems } from './demo-items.ts'
import { hostLanguage } from './locale.ts'
import {
  normalizeHangyuTodoDueAt, normalizeHangyuTodoNote, normalizeHangyuTodoTitle,
  priorityPatch, type HangyuTodoPatch,
} from './model.ts'
import type { HangyuTodoStore } from './store.ts'

const BASE = '/yuanshu-hangyu-tasks/todos'
const BODY_LIMIT = 64 * 1024

/** 注册航宇待办 CRUD 路由。 */
export function registerHangyuTodoRoutes(scope: Context, forOwner: (key: string) => HangyuTodoStore): void {
  scope.effect(() => scope.webServer.register({
    kind: 'prefix', path: BASE, auth: 'required',
    async handler(req, res) {
      const send = (status: number, payload?: object): void => {
        res.writeHead(status, { 'cache-control': 'no-store', 'content-type': 'application/json' })
        res.end(payload === undefined ? undefined : JSON.stringify(payload))
      }
      if (req.headers.authorization === undefined || !/^Bearer [^\s]+$/u.test(req.headers.authorization)) {
        send(401)
        return
      }
      if (req.method !== 'GET' && req.headers['sec-fetch-site'] !== 'same-origin') {
        send(403)
        return
      }
      const owner = await scope.yuanshuTodoIdentity.request(req, 'hangyu').catch(() => undefined)
      if (!owner) { send(403); return }
      const store = forOwner(owner)
      const language = hostLanguage(scope)
      const id = decodeURIComponent(new URL(req.url ?? '/', 'http://localhost').pathname.slice(BASE.length)).replace(/^\//u, '')
      try {
        if (req.method === 'GET' && id === '') {
          send(200, { owner, data: localizeDemoTodoItems(await store.list(), language) })
          return
        }
        if (req.method === 'POST' && id === '') {
          const body = await readJson(req)
          send(200, { data: localizeDemoTodoItem(await store.add({
            title: normalizeHangyuTodoTitle(body.title),
            ...priorityPatch(body.priority),
            dueAt: normalizeHangyuTodoDueAt(body.dueAt),
            note: normalizeHangyuTodoNote(body.note),
          }), language) })
          return
        }
        if (req.method === 'PATCH' && id !== '') {
          const body = await readJson(req)
          const patch: HangyuTodoPatch & { reminded?: boolean } = {
            ...priorityPatch(body.priority),
            ...(body.title === undefined ? {} : { title: normalizeHangyuTodoTitle(body.title) }),
            ...(body.dueAt === undefined ? {} : { dueAt: normalizeHangyuTodoDueAt(body.dueAt) }),
            ...(body.note === undefined ? {} : { note: normalizeHangyuTodoNote(body.note) }),
            ...(typeof body.done === 'boolean' ? { done: body.done } : {}),
            ...(body.reminded === true ? { reminded: true } : {}),
          }
          const item = await store.update(id, patch)
          send(item === undefined ? 404 : 200, item === undefined ? undefined : { data: localizeDemoTodoItem(item, language) })
          return
        }
        if (req.method === 'DELETE' && id !== '') {
          send(await store.remove(id) ? 200 : 404)
          return
        }
        send(405)
      } catch (error) {
        send(400, { error: error instanceof Error ? error.message : '航宇待办操作失败' })
      }
    },
  }), 'yuanshu-hangyu-tasks: local todos')
}

async function readJson(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Uint8Array[] = []
  let size = 0
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    size += buffer.length
    if (size > BODY_LIMIT) throw new Error('请求内容过大')
    chunks.push(buffer)
  }
  const text = Buffer.concat(chunks).toString('utf8').trim()
  if (text === '') return {}
  const parsed: unknown = JSON.parse(text)
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) throw new Error('请求格式不正确')
  return Object.fromEntries(Object.entries(parsed))
}
