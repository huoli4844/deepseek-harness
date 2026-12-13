/** 本地库连接状态联调：使用真实临时 SQLite，通过同步路由检测当前连接，不请求远端服务。 */
import { expect, it, vi } from 'vitest'
import { CapabilityCatalogStore } from '../src/capability-catalog/store.ts'
import { field } from '../src/business-forms/model.ts'
import { registerIntegrationStatus } from '../src/integration-status.ts'

it('实际读库成功显示已连接，连接关闭后显示异常，单独检测不访问云端', async () => {
  const store = new CapabilityCatalogStore(':memory:')
  let closed = false
  try {
    const routes = new Map<string, (req: unknown, res: unknown) => Promise<void>>()
    const refresh = vi.fn()
    const databaseHealth = vi.fn(() => store.health())
    const scope = {
      effect: (install: () => unknown) => { install() },
      logger: { info: vi.fn(), warn: vi.fn() },
      mcpManager: { list: () => [], refreshCatalog: refresh },
      webServer: { register: (route: { path: string; handler: (req: unknown, res: unknown) => Promise<void> }) => {
        routes.set(route.path, route.handler)
      } },
    }
    registerIntegrationStatus(scope as never, { api: 'https://backend.test', server: 'test', databaseHealth })
    const test = routes.get('/yuanshu-workbench/integration-status/test')!
    const invoke = async () => {
      let status = 0, body = ''
      await test({ method: 'POST', headers: { 'sec-fetch-site': 'same-origin' },
        async *iterator() { yield JSON.stringify({ target: 'database' }) } }, {
        writeHead: (code: number) => { status = code }, end: (value: string) => { body = value },
      })
      expect(status).toBe(200)
      const snapshot: unknown = JSON.parse(body)
      return snapshot
    }
    expect(store.health()).toEqual({ connected: true, schemaVersion: 1 })
    const healthy = await invoke()
    expect(healthy).toMatchObject({ database: { connected: true, state: 'connected' } })
    expect(field(field(healthy, 'database'), 'checkedAt')).toMatch(/T/u)
    store.close(); closed = true
    expect(await invoke()).toMatchObject({ database: { connected: false, state: 'failed' } })
    expect(databaseHealth).toHaveBeenCalledTimes(2)
    expect(refresh).not.toHaveBeenCalled()
  } finally { if (!closed) store.close() }
})
