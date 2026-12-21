/** 数据同步详情只读路由：复用当前 MCP 工具目录与在线 Swagger 缓存，不执行任何业务接口。 */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-host-webserver'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { createSwaggerLookup } from './plugins/yuanshu-equipment-intake/swagger-create-catalog.ts'
import { apiDefinition, apiOperations, mcpDefinition } from './integration-catalog-model.ts'
import { loadEmployee, YuanShuIdentityUnavailable, YuanShuSessionExpired } from './employee.ts'
import { field } from './business-forms/model.ts'

const listPath = '/yuanshu-workbench/integration-status/catalog'
const definitionPath = '/yuanshu-workbench/integration-status/definition'
const pageSize = 30

function send(res: ServerResponse, status: number, body: object): void {
  res.writeHead(status, { 'cache-control': 'no-store', 'content-type': 'application/json; charset=utf-8' })
  res.end(JSON.stringify(body))
}

function query(req: IncomingMessage): URLSearchParams {
  return new URL(req.url ?? '/', 'http://localhost').searchParams
}

function authorized(req: IncomingMessage): boolean {
  const token = req.headers.authorization, tenant = req.headers['x-active-tenant']
  return typeof token === 'string' && /^Bearer [^\s]+$/u.test(token) &&
    typeof tenant === 'string' && /^[A-Za-z0-9_-]{1,128}$/u.test(tenant)
}

/** 注册目录列表和单项定义的只读接口。 */
export function registerIntegrationCatalog(scope: Context, server: string, api: string,
  catalog: () => ReturnType<typeof createSwaggerLookup> | undefined): void {
  for (const path of [listPath, definitionPath]) {
    scope.effect(() => scope.webServer.register({ kind: 'exact', path, auth: 'required',
      async handler(req, res) {
        if (req.method !== 'GET') { send(res, 405, { error: 'method_not_allowed' }); return }
        if (!authorized(req)) { send(res, 403, { error: 'credentials_required' }); return }
        const params = query(req), target = params.get('target')
        if (target !== 'knowledge' && target !== 'api') { send(res, 400, { error: 'invalid_target' }); return }
        try {
          if (target === 'knowledge') {
            const authorization = req.headers.authorization ?? '', tenant = String(req.headers['x-active-tenant'])
            let employee: Awaited<ReturnType<typeof loadEmployee>>
            try {
              employee = await loadEmployee(api, { authorization, 'X-Active-Tenant': tenant }, AbortSignal.timeout(10_000))
            } catch (error) {
              // 访问令牌失效返回 401 交给客户端静默刷新后重放；其余身份读取失败按目录不可用处理。
              if (error instanceof YuanShuSessionExpired) { send(res, 401, { error: 'credentials_expired' }); return }
              if (error instanceof YuanShuIdentityUnavailable && error.upstream === 403) {
                send(res, 403, { error: 'identity_unavailable' }); return
              }
              throw error
            }
            let result: unknown
            try {
              result = await scope.mcpManager.projectionReader(server)('workbench_profile', AbortSignal.timeout(10_000))
            } catch (error) {
              scope.logger.warn('元枢知识库工具目录读取失败：%s', error instanceof Error ? error.message : String(error))
              send(res, 503, { error: 'knowledge_unavailable' }); return
            }
            const profile = field(field(result, 'structuredContent'), 'data')
            if (field(profile, 'user_id') !== employee.userId || String(field(profile, 'tenant_id')) !== employee.tenantId) {
              send(res, 403, { error: 'identity_mismatch' }); return
            }
            const tools = scope.mcpManager.catalogTools(server)
            if (path === definitionPath) {
              const tool = tools.find(item => item.name === params.get('name'))
              send(res, tool ? 200 : 404, tool ? { definition: mcpDefinition(tool) } : { error: 'not_found' })
              return
            }
            const term = (params.get('q') ?? '').trim().toLocaleLowerCase()
            const filtered = tools.filter(item => `${item.name} ${item.description ?? ''}`.toLocaleLowerCase().includes(term))
            const offset = Math.min(100_000, Math.max(0, Number(params.get('offset')) || 0))
            send(res, 200, { total: filtered.length, items: filtered.slice(offset, offset + pageSize).map(item => ({
              name: item.name, summary: item.description ?? '',
            })) })
            return
          }
          const doc = await catalog()?.document()
          if (!doc) { send(res, 503, { error: 'catalog_unavailable' }); return }
          if (path === definitionPath) {
            const definition = apiDefinition(doc, params.get('path') ?? '', params.get('method') ?? '')
            send(res, definition ? 200 : 404, definition ? { definition } : { error: 'not_found' })
            return
          }
          const term = (params.get('q') ?? '').trim().toLocaleLowerCase()
          const filtered = apiOperations(doc).filter(item =>
            `${item.method} ${item.path} ${item.summary} ${item.operationId} ${item.tag}`.toLocaleLowerCase().includes(term))
          const offset = Math.min(100_000, Math.max(0, Number(params.get('offset')) || 0))
          send(res, 200, { total: filtered.length, items: filtered.slice(offset, offset + pageSize) })
        } catch (error) {
          scope.logger.warn('元枢接入目录详情读取失败：%s', error instanceof Error ? error.message : String(error))
          send(res, 503, { error: 'catalog_unavailable' })
        }
      },
    }), `yuanshu: integration ${path === listPath ? 'catalog' : 'definition'}`)
  }
}
