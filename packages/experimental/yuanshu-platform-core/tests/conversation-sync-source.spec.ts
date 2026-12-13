/** 后台同步协议验证：版本匹配写入，上传体只有角色、文本和时间。 */
import { afterEach, expect, it, vi } from 'vitest'
import { saveConversation } from '../src/conversation-sync/source.ts'

afterEach(() => { vi.unstubAllGlobals() })

it('依次保存会话元数据和净化后的 session_log Blob', async () => {
  const requests: { path: string; init: RequestInit }[] = []
  vi.stubGlobal('fetch', vi.fn(async (url: URL, init: RequestInit) => {
    requests.push({ path: url.pathname, init })
    if (url.pathname.endsWith('/snapshot')) return Response.json({ code: 200, data: { sessions: [] } })
    return Response.json({ code: 200, data: {} })
  }))
  await saveConversation('https://api.example', { authorization: 'Bearer test', tenant: 'tenant' },
    'ec495daa-a581-45df-9524-66a255467c47', [
      { role: 'user', text: '你好', time: '2026-12-06T01:00:00.000Z' },
      { role: 'assistant', text: '您好', time: '2026-12-06T01:00:01.000Z' },
    ])
  expect(requests.map(item => item.path)).toEqual([
    '/api/v1/apps/deepseek-harness/sync/snapshot',
    '/api/v1/apps/deepseek-harness/sync/sessions/ec495daa-a581-45df-9524-66a255467c47/meta',
    '/api/v1/apps/deepseek-harness/sync/sessions/ec495daa-a581-45df-9524-66a255467c47/blobs/session_log/conversation.json',
  ])
  const metaBody = requests[1]?.init.body, blobBody = requests[2]?.init.body
  if (typeof metaBody !== 'string' || typeof blobBody !== 'string') throw new Error('预期 JSON 字符串请求体')
  expect(JSON.parse(metaBody)).toMatchObject({ session_format_version: 4, version: 0 })
  expect(new Headers(requests[2]?.init.headers).get('If-Match')).toBe('0')
  expect(JSON.parse(blobBody)).toEqual({ format: 'yuanshu-conversation-v1', messages: [
    { role: 'user', text: '你好', time: '2026-12-06T01:00:00.000Z' },
    { role: 'assistant', text: '您好', time: '2026-12-06T01:00:01.000Z' },
  ] })
})

it('服务端版本冲突时重新读取快照并用最新 Blob 版本重试', async () => {
  let snapshots = 0, uploads = 0
  const versions: string[] = []
  vi.stubGlobal('fetch', vi.fn(async (url: URL, init: RequestInit) => {
    if (url.pathname.endsWith('/snapshot')) {
      snapshots++
      return Response.json({ code: 200, data: { sessions: [{
        client_session_id: 'ec495daa-a581-45df-9524-66a255467c47', version: snapshots,
        blobs: [{ kind: 'session_log', path: 'conversation.json', version: snapshots }],
      }] } })
    }
    if (url.pathname.endsWith('/conversation.json')) {
      uploads++
      versions.push(new Headers(init.headers).get('If-Match') ?? '')
      if (uploads === 1) return Response.json({ code: 409, message: '版本冲突' }, { status: 409 })
    }
    return Response.json({ code: 200, data: {} })
  }))
  await saveConversation('https://api.example', { authorization: 'Bearer test', tenant: 'tenant' },
    'ec495daa-a581-45df-9524-66a255467c47', [{ role: 'user', text: '你好', time: '2026-12-06T01:00:00.000Z' }])
  expect(versions).toEqual(['1', '2'])
})
