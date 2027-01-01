import type { IncomingMessage, ServerResponse } from 'node:http'
import { createServer, request as httpRequest } from 'node:http'
import { createHash, randomBytes } from 'node:crypto'
import type { AddressInfo } from 'node:net'
import { Context } from '@deepseek-ai/cordis'
import type { WebRoute } from '@deepseek-ai/dsh-host-webserver'
import { afterEach, expect, it, vi } from 'vitest'
import { apply, Config, inject, tunnelChatUpgrade } from '../src/index.ts'

let context: Context | undefined

afterEach(async () => {
  const active = context
  context = undefined
  await active?.fiber.dispose()
  vi.unstubAllGlobals()
})

function setup(rejection: 401 | 403 | undefined): {
  route: WebRoute
  response: ServerResponse
  disposers: Array<ReturnType<typeof vi.fn>>
  responseState: {
    status: number | undefined
    headers: Record<string, string> | undefined
    body: string | undefined
  }
  entryUrl: ReturnType<typeof vi.fn>
} {
  const routes: WebRoute[] = []
  const disposers: Array<ReturnType<typeof vi.fn>> = []
  const active = new Context()
  context = active
  active.provide('webServer', {
    register(route: WebRoute) {
      routes.push(route)
      const dispose = vi.fn()
      disposers.push(dispose)
      return dispose
    },
    registerUpgrade() {
      const dispose = vi.fn()
      disposers.push(dispose)
      return dispose
    },
  } as never)
  const entryUrl = vi.fn((url: string) => `${url}?token=launch-token`)
  active.on('webserver/entry-url', (baseUrl, entries) => {
    entries.push({ label: 'dsh web', url: entryUrl(baseUrl), open: true })
  })
  const connection = {
    admit: vi.fn(() => rejection === undefined ? { peer: {} } : { rejection }),
  }
  active.provide('connection', connection as never)
  active.provide('webApp', { getAdvertisedUrl: () => 'https://example.test/workbench/' } as never)
  apply(active, new Config({ yuanshuApiUrl: 'https://yuanshu.test' }))

  const route = routes.find(candidate => candidate.path === '/yuanshu-token')
  if (route === undefined) throw new Error('yuanshu-login-server: authentication handoff route is missing')
  const responseState = {
    status: undefined as number | undefined,
    headers: undefined as Record<string, string> | undefined,
    body: undefined as string | undefined,
  }
  const response = {
    writeHead(status: number, headers?: Record<string, string>) {
      responseState.status = status
      responseState.headers = headers
      return this
    },
    end(body?: string) {
      responseState.body = body
      return this
    },
  } as never as ServerResponse
  return { route, response, responseState, disposers, entryUrl }
}

function request(headers: Record<string, string>, remoteAddress?: string): IncomingMessage {
  return { headers, socket: { remoteAddress } } as IncomingMessage
}

it.each(['127.0.0.1', '::1', '192.0.2.8', undefined])('旧离线请求头不能绕过认证：%s', async (address) => {
  const { route, response, responseState, entryUrl } = setup(401)
  await route.handler(request({ host: 'localhost', 'x-yuanshu-offline-login': '1' }, address), response)
  expect(responseState.status).toBe(401)
  expect(entryUrl).not.toHaveBeenCalled()
})

it('旧离线请求头不能绕过Host和Origin围栏', async () => {
  const { route, response, responseState } = setup(403)
  await route.handler(request({ host: 'evil.test', 'x-yuanshu-offline-login': '1' }, '127.0.0.1'), response)
  expect(responseState.status).toBe(403)
})

it('declares the nested authentication service used by Connection admission', () => {
  expect(inject).toContain('connection.authentication')
})

it('publishes the external identity marker so the account launcher yields its slot', async () => {
  setup(undefined)
  const table: Array<{ kind: string; name: string; value: unknown }> = []
  context!.emit('webserver/index-inject', table as never, undefined as never)
  expect(table).toContainEqual({
    kind: 'global',
    name: '__DSH_EXTERNAL_IDENTITY__',
    value: { accountLauncher: true },
  })
})

it('rejects a request with neither a Harness session nor a YuanShu token', async () => {
  const { route, response, responseState, entryUrl } = setup(401)
  await route.handler(request({ host: 'example.test' }), response)

  expect(responseState.status).toBe(401)
  expect(responseState.headers?.['cache-control']).toBe('no-store')
  expect(responseState.body).toBeUndefined()
  expect(entryUrl).not.toHaveBeenCalled()
})

it('rejects a YuanShu token the backend does not accept', async () => {
  const { route, response, responseState, entryUrl } = setup(401)
  const fetchMock = vi.fn(async () => new Response(null, { status: 401 }))
  vi.stubGlobal('fetch', fetchMock)
  await route.handler(request({ host: 'example.test', authorization: 'Bearer expired' }), response)

  expect(fetchMock).toHaveBeenCalledWith('https://yuanshu.test/api/v1/user/tenants', expect.objectContaining({
    headers: { authorization: 'Bearer expired' },
  }))
  expect(responseState.status).toBe(401)
  expect(responseState.headers?.['cache-control']).toBe('no-store')
  expect(entryUrl).not.toHaveBeenCalled()
})

it('returns the authenticated URL once the YuanShu backend accepts the token', async () => {
  const { route, response, responseState, entryUrl } = setup(401)
  vi.stubGlobal('fetch', vi.fn(async () => new Response('[]', { status: 200 })))
  await route.handler(request({ host: 'example.test', authorization: 'Bearer valid' }), response)

  expect(responseState.status).toBe(200)
  expect(responseState.headers?.['cache-control']).toBe('no-store')
  expect(responseState.headers?.['content-type']).toBe('application/json; charset=utf-8')
  expect(entryUrl).toHaveBeenCalledWith('https://example.test/workbench/')
  expect(JSON.parse(responseState.body as string)).toEqual({
    url: 'https://example.test/workbench/?token=launch-token',
  })
})

it('rejects the handoff when the YuanShu backend is unreachable', async () => {
  const { route, response, responseState, entryUrl } = setup(401)
  vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('connect ECONNREFUSED') }))
  await route.handler(request({ host: 'example.test', authorization: 'Bearer valid' }), response)

  expect(responseState.status).toBe(401)
  expect(entryUrl).not.toHaveBeenCalled()
})

it('does not fall back to a token when the host fence rejects the request', async () => {
  const { route, response, responseState } = setup(403)
  const fetchMock = vi.fn()
  vi.stubGlobal('fetch', fetchMock)
  await route.handler(request({ host: 'evil.test', authorization: 'Bearer valid' }), response)

  expect(responseState.status).toBe(403)
  expect(responseState.headers?.['cache-control']).toBe('no-store')
  expect(fetchMock).not.toHaveBeenCalled()
})

it('returns an authenticated URL for the advertised app root to an authenticated session', async () => {
  const { route, response, responseState, entryUrl } = setup(undefined)
  await route.handler(request({ host: 'example.test' }), response)

  expect(responseState.status).toBe(200)
  expect(responseState.headers?.['cache-control']).toBe('no-store')
  expect(responseState.headers?.['content-type']).toBe('application/json; charset=utf-8')
  expect(entryUrl).toHaveBeenCalledWith('https://example.test/workbench/')
  expect(JSON.parse(responseState.body as string)).toEqual({
    url: 'https://example.test/workbench/?token=launch-token',
  })
})

it('releases all web-server routes when the plugin context is disposed', async () => {
  const { disposers } = setup(undefined)
  const active = context
  context = undefined
  await active?.fiber.dispose()

  expect(disposers).toHaveLength(6)
  for (const dispose of disposers) expect(dispose).toHaveBeenCalledOnce()
})

const WS_MAGIC = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11'

/** 对本地服务器发起一次 WebSocket 升级请求，返回升级后的套接字与握手材料。 */
function localUpgrade(port: number, protocol: string): Promise<{ socket: import('node:net').Socket
  accept: string | undefined
  key: string }> {
  return new Promise((resolve, reject) => {
    const key = randomBytes(16).toString('base64')
    const req = httpRequest({
      host: '127.0.0.1', port, path: '/yuanshu-api/api/v1/ws/im',
      headers: { connection: 'Upgrade', upgrade: 'websocket', 'sec-websocket-key': key,
        'sec-websocket-version': '13', 'sec-websocket-protocol': protocol },
    })
    req.on('upgrade', (res, socket) => resolve({ socket, accept: res.headers['sec-websocket-accept'], key }))
    req.on('response', res => reject(new Error('upgrade refused: ' + String(res.statusCode))))
    req.on('error', reject)
    req.end()
  })
}

async function listen(server: ReturnType<typeof createServer>): Promise<number> {
  await new Promise<void>((resolve) => { server.listen(0, '127.0.0.1', () => { resolve() }) })
  return (server.address() as AddressInfo).port
}

/** 收尾本地服务器；升级套接字不在 closeAllConnections 跟踪内，需调用方先显式销毁。 */
function closeAll(servers: Array<ReturnType<typeof createServer>>): void {
  for (const server of servers) {
    server.closeAllConnections()
    server.close()
  }
}

it('聊天 WebSocket 隧道转发握手与子协议票据，并双向搬运帧', async () => {
  const seen = { path: '', protocol: '' }
  const upstream = createServer((_req, res) => { res.writeHead(500); res.end() })
  upstream.on('upgrade', (req, socket) => {
    seen.path = req.url ?? ''
    seen.protocol = String(req.headers['sec-websocket-protocol'] ?? '')
    const accept = createHash('sha1').update(String(req.headers['sec-websocket-key'] ?? '') + WS_MAGIC).digest('base64')
    socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n'
      + `Sec-WebSocket-Accept: ${accept}\r\n\r\n`)
    socket.on('data', (chunk: Buffer) => { socket.write(chunk) })
  })
  const upstreamUrl = `http://127.0.0.1:${String(await listen(upstream))}`
  const local = createServer((_req, res) => { res.writeHead(404); res.end() })
  let serverSide: import('node:net').Socket | undefined
  local.on('upgrade', (req, socket, head) => {
    serverSide = socket
    tunnelChatUpgrade(req, socket, head, upstreamUrl)
  })
  const localPort = await listen(local)
  try {
    const { socket, accept, key } = await localUpgrade(localPort, 'im.v1, one-time-ticket')
    expect(seen.path).toBe('/api/v1/ws/im')
    expect(seen.protocol).toBe('im.v1, one-time-ticket')
    expect(accept).toBe(createHash('sha1').update(key + WS_MAGIC).digest('base64'))
    const reply = await new Promise<string>((resolve, reject) => {
      socket.once('data', (chunk: Buffer) => { resolve(chunk.toString()) })
      socket.once('error', reject)
      socket.write('frame-payload')
    })
    expect(reply).toBe('frame-payload')
    socket.destroy()
  } finally {
    serverSide?.destroy()
    closeAll([local, upstream])
  }
})

it('上游拒绝升级时把拒绝状态透传给客户端走失败分支', async () => {
  const upstream = createServer((_req, res) => { res.writeHead(500); res.end() })
  upstream.on('upgrade', (_req, socket) => {
    socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\nContent-Length: 0\r\n\r\n')
  })
  const upstreamUrl = `http://127.0.0.1:${String(await listen(upstream))}`
  const local = createServer((_req, res) => { res.writeHead(404); res.end() })
  local.on('upgrade', (req, socket, head) => { tunnelChatUpgrade(req, socket, head, upstreamUrl) })
  const localPort = await listen(local)
  try {
    await expect(localUpgrade(localPort, 'im.v1, expired')).rejects.toThrow('403')
  } finally {
    closeAll([local, upstream])
  }
})
