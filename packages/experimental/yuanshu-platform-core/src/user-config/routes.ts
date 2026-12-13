/** 个人配置同源代理：固定当前用户配置路径、校验登录与租户，不代理任意 URL 或保存凭据。 */
import type { Context } from '@deepseek-ai/cordis'
import { loadEmployee } from '../employee.ts'

/** 注册当前用户 JSON 配置读写；授权由云端本人资源规则执行，不使用业务新增权限旁路。 */
export function registerUserConfigRoutes(ctx: Context, api: string): void {
  const lifetime = new AbortController()
  ctx.effect(() => () => { lifetime.abort() }, 'yuanshu: close personal config proxy')
  ctx.effect(() => ctx.webServer.register({ kind: 'exact', path: '/yuanshu-workbench/personal-config', auth: 'required',
    async handler(req, res) {
      const send = (status: number, value: unknown) => {
        res.writeHead(status, { 'cache-control': 'no-store', 'content-type': 'application/json; charset=utf-8' })
        res.end(JSON.stringify(value))
      }
      const authorization = req.headers.authorization, tenant = req.headers['x-active-tenant']
      const method = req.method ?? ''
      if (!['GET', 'POST', 'PUT'].includes(method)) { send(405, {}); return }
      if (!authorization || !/^Bearer [^\s]+$/u.test(authorization) || typeof tenant !== 'string' || !tenant) {
        send(401, { message: '请先登录元枢' }); return
      }
      if (method !== 'GET' && req.headers['sec-fetch-site'] !== 'same-origin') { send(403, {}); return }
      const params = new URL(req.url ?? '/', 'http://localhost').searchParams
      const id = params.get('id')
      if (id !== null && !/^[1-9]\d{0,18}$/u.test(id) || method === 'PUT' && !id || method === 'POST' && id) {
        send(400, { message: '配置标识无效' }); return
      }
      const signal = AbortSignal.any([lifetime.signal, AbortSignal.timeout(20_000)])
      try {
        const employee = await loadEmployee(api, { authorization, 'X-Active-Tenant': tenant }, signal)
        if (tenant !== employee.tenantId && tenant !== employee.tenantCode) { send(403, {}); return }
        let body: string | undefined
        if (method !== 'GET') {
          const chunks: Buffer[] = []; let size = 0
          for await (const chunk of req.iterator({ destroyOnReturn: false }) as AsyncIterableIterator<string | Uint8Array>) {
            const bytes = Buffer.from(chunk); size += bytes.length
            if (size > 512 * 1024) { send(413, { message: '个人配置超过大小限制' }); return }
            chunks.push(bytes)
          }
          const value: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'))
          if (typeof value !== 'object' || value === null || Reflect.get(value, 'name') !== 'yuanshu-workbench-v1'
            || Reflect.get(value, 'config') === undefined) { send(400, { message: '个人配置格式无效' }); return }
          const config: unknown = Reflect.get(value, 'config')
          body = JSON.stringify({ name: 'yuanshu-workbench-v1', config })
        }
        const suffix = id ? `/${id}` : method === 'POST' ? '' : `?page=${Math.max(1, Math.min(10000, Number(params.get('page')) || 1))}&page_size=100`
        const response = await fetch(`${api.replace(/\/+$/u, '')}/api/v1/user/configs${suffix}`, {
          method, headers: { authorization, 'X-Active-Tenant': tenant, 'content-type': 'application/json' }, ...(body ? { body } : {}),
          signal, redirect: 'error',
        })
        const payload: unknown = await response.json()
        send(response.status, payload)
      } catch (error) {
        ctx.logger.warn('个人配置代理失败：%s', error instanceof Error ? error.name : 'unknown')
        send(502, { message: '个人配置服务暂不可用，请稍后重试' })
      }
    },
  }), 'yuanshu: personal config routes')
}
