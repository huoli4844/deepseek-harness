/** 本体流程只读路由：向客户端提供插件内置 ontology 目录中的流程定义；不读取本地资料包或业务数据库。 */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-host-webserver'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { ontologyDirectory } from './ontology-content.ts'

const ROUTE = '/yuanshu-hangyu/ontology-flows'
const MAX_FILES = 40
const MAX_FILE_BYTES = 512 * 1024
const MAX_TOTAL_BYTES = 4 * 1024 * 1024

/**
 * 读取随包 ontology 目录中的本体流程 JSON；跳过损坏、非对象或超限文件。
 * @param directory - 本体流程目录，默认随包 ontology 目录。
 * @returns 有效流程 JSON 原始对象列表，按文件名排序。
 */
export function readOntologyFlows(directory: string = ontologyDirectory()): unknown[] {
  let names: string[]
  try {
    names = readdirSync(directory, { withFileTypes: true })
      .filter(entry => entry.isFile() && entry.name.endsWith('.json'))
      .map(entry => entry.name).sort()
  } catch {
    // 随包目录缺失时返回空列表，由客户端显示暂无流程。
    return []
  }
  const flows: unknown[] = []
  let total = 0
  for (const name of names.slice(0, MAX_FILES)) {
    let raw: Buffer
    try {
      raw = readFileSync(join(directory, name))
    } catch {
      // 单个文件暂不可读时跳过，不中断其余本体流程。
      continue
    }
    if (raw.byteLength > MAX_FILE_BYTES) continue
    if (total + raw.byteLength > MAX_TOTAL_BYTES) break
    let parsed: unknown
    try {
      parsed = JSON.parse(raw.toString('utf8'))
    } catch {
      // 单个流程文件损坏时跳过，保留其余可用流程。
      continue
    }
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) continue
    flows.push(parsed)
    total += raw.byteLength
  }
  return flows
}

/** 注册本体流程只读路由，登录会话按 GET 获取流程数据。 */
export function registerOntologyRoutes(ctx: Context): void {
  ctx.inject(['webServer'], (scope) => {
    scope.effect(() => scope.webServer.register({
      kind: 'exact', path: ROUTE, auth: 'required',
      handler(req, res) {
        if (req.method !== 'GET') {
          res.writeHead(405, { allow: 'GET' })
          res.end()
          return
        }
        res.writeHead(200, {
          'content-type': 'application/json; charset=utf-8',
          'cache-control': 'no-store',
          'x-content-type-options': 'nosniff',
        })
        res.end(JSON.stringify({ flows: readOntologyFlows() }))
      },
    }), 'yuanshu-hangyu: ontology flows route')
  })
}
