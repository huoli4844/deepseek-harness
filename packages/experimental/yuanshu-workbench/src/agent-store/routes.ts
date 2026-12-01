/** 智能体包同源路由：员工令牌代理后台，独立管理本机智能体包目录。 */
import type { Context } from '@deepseek-ai/cordis'
import { listLocalAgentPackages, localAgentsRoot, packageLocalAgent, uninstallLocalAgent } from './local.ts'
import { AgentStoreError, downloadAgentPackage, listAgentPackages, uploadAgentPackage } from './source.ts'
import { packagePreset, type PresetDocument } from './preset-package.ts'

const BASE = '/yuanshu-workbench/agent-store'
const SAFE = /^[a-z][a-z0-9-]{1,80}$/u
const VERSION = /^[A-Za-z0-9._-]{1,80}$/u

/** 注册智能体包管理端点。 */
export function registerAgentStoreRoutes(scope: Context, api: string,
  readPreset: (id: string) => Promise<PresetDocument>): void {
  const root = localAgentsRoot()
  scope.effect(() => scope.webServer.register({
    kind: 'prefix', path: BASE, auth: 'required',
    async handler(req, res) {
      const send = (status: number, payload?: object): void => {
        res.writeHead(status, { 'cache-control': 'no-store', 'content-type': 'application/json' })
        res.end(payload === undefined ? undefined : JSON.stringify(payload))
      }
      const authorization = req.headers.authorization
      if (authorization === undefined || !/^Bearer [^\s]+$/u.test(authorization)) { send(401); return }
      if (req.method !== 'GET' && req.headers['sec-fetch-site'] !== 'same-origin') { send(403); return }
      const tenant = req.headers['x-active-tenant']
      const auth = { api, authorization, tenant: typeof tenant === 'string' ? tenant : undefined }
      const path = new URL(req.url ?? '/', 'http://localhost').pathname.slice(BASE.length).replace(/^\//u, '')
      try {
        if (req.method === 'GET' && path === '') { send(200, { data: await listAgentPackages(auth) }); return }
        if (req.method === 'GET' && path === 'local') { send(200, { data: await listLocalAgentPackages(root) }); return }
        const download = /^([^/]+)\/([^/]+)\/download$/u.exec(path)
        if (req.method === 'GET' && download !== null) {
          const code = download[1] ?? ''
          const version = download[2] ?? ''
          if (!SAFE.test(code) || !VERSION.test(version)) { send(400); return }
          const bytes = await downloadAgentPackage(auth, code, version)
          res.writeHead(200, {
            'cache-control': 'no-store', 'content-type': 'application/zip',
            'content-length': String(bytes.byteLength),
            'content-disposition': `attachment; filename="${code}-${version}.zip"`,
          })
          res.end(Buffer.from(bytes))
          return
        }
        const local = /^local\/([^/]+)$/u.exec(path)
        if (local !== null) {
          const code = local[1] ?? ''
          if (!SAFE.test(code)) { send(400); return }
          if (req.method === 'POST') {
            const bundle = await packageLocalAgent(root, code)
            await uploadAgentPackage(auth, { ...bundle.package, manifest: bundle.manifest, archive: bundle.archive })
            send(200, { data: { code } })
            return
          }
          if (req.method === 'DELETE') {
            await uninstallLocalAgent(root, code)
            send(200, { data: { code } })
            return
          }
        }
        const preset = /^presets\/([^/]+)$/u.exec(path)
        if (preset !== null && req.method === 'POST') {
          const code = decodeURIComponent(preset[1] ?? '')
          if (!SAFE.test(code)) { send(400); return }
          const document = await readPreset(code)
          const bundle = packagePreset(document, code)
          await uploadAgentPackage(auth, bundle)
          send(200, { data: { code, version: bundle.version } })
          return
        }
        send(405)
      } catch (error) {
        if (error instanceof AgentStoreError) { send(error.status, { error: error.message }); return }
        scope.logger.warn(`yuanshu: agent store failed: ${error instanceof Error ? error.message : String(error)}`)
        send(502, { error: '智能体包操作失败' })
      }
    },
  }), 'yuanshu: agent store routes')
}
