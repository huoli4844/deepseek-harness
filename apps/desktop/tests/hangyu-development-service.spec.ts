/** 验证桌面开发入口只复用可信本机航宇服务，不关闭外部进程。 */
import { createServer, type Server } from 'node:http'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it, onTestFinished } from 'vitest'
import { startHangyuDevelopmentService } from '../scripts/hangyu-development-service.ts'

async function listen(body: object): Promise<{ readonly server: Server; readonly port: number }> {
  const server = createServer((_req, response) => {
    response.writeHead(200, { 'content-type': 'application/json' })
    response.end(JSON.stringify(body))
  })
  await new Promise<void>((resolve) => { server.listen(0, '127.0.0.1', resolve) })
  const address = server.address()
  if (address === null || typeof address === 'string') throw new Error('测试服务没有 TCP 端口')
  onTestFinished(async () => { await new Promise<void>((resolve) => { server.close(() => { resolve() }) }) })
  return { server, port: address.port }
}

it('复用现有健康服务，停止句柄不会终止外部服务', async () => {
  const { port } = await listen({ status: 'ok', service: 'hangyu-backend' })
  const service = await startHangyuDevelopmentService('/tmp/unused-workspace', port)
  expect(service?.owned).toBe(false)
  await service?.stop()
  const response = await fetch(`http://127.0.0.1:${String(port)}/health`)
  expect(response.ok).toBe(true)
})

it('拒绝占用同一端口的其他服务', async () => {
  const { port } = await listen({ status: 'ok', service: 'unrelated' })
  await expect(startHangyuDevelopmentService('/tmp/unused-workspace', port)).rejects.toThrow('another service')
})

it('缺少本地环境时不阻止桌面入口运行', async () => {
  const { server, port } = await listen({ status: 'ok', service: 'temporary' })
  await new Promise<void>((resolve) => { server.close(() => { resolve() }) })
  const workspace = mkdtempSync(join(tmpdir(), 'hangyu-dev-workspace-'))
  onTestFinished(() => { rmSync(workspace, { recursive: true, force: true }) })
  expect(await startHangyuDevelopmentService(workspace, port)).toBeUndefined()
})
