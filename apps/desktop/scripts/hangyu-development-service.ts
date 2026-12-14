/** 航宇开发数据服务生命周期：仅在本机开发入口启动，且只清理自己创建的进程。 */
import { spawn, type ChildProcess } from 'node:child_process'
import { closeSync, existsSync, mkdirSync, openSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

const SERVICE_NAME = 'hangyu-backend'
const STARTUP_ATTEMPTS = 40

/** 开发版启动器所持有的服务进程；复用外部服务时没有停止动作。 */
export interface HangyuDevelopmentService {
  readonly owned: boolean
  readonly endpoint: string
  stop(): Promise<void>
}

type ProbeResult = 'healthy' | 'unavailable' | 'unexpected'

async function probe(endpoint: string): Promise<ProbeResult> {
  let response: Response
  try {
    response = await fetch(`${endpoint}/health`, { signal: AbortSignal.timeout(500) })
  } catch {
    return 'unavailable'
  }
  if (!response.ok) return 'unexpected'
  try {
    const body: unknown = await response.json()
    return typeof body === 'object' && body !== null && 'service' in body && body.service === SERVICE_NAME
      ? 'healthy' : 'unexpected'
  } catch {
    return 'unexpected'
  }
}

async function stopOwned(child: ChildProcess): Promise<void> {
  if (child.exitCode !== null || child.signalCode !== null) return
  const exited = new Promise<void>((resolveExit) => { child.once('exit', () => { resolveExit() }) })
  child.kill('SIGTERM')
  await Promise.race([exited, delay(1500)])
  if (child.exitCode === null && child.signalCode === null) {
    child.kill('SIGKILL')
    await exited
  }
}

/**
 * 复用健康的本机 API，或从相邻 hangyu-backend 目录启动开发服务。
 * 缺少 Python 环境或连接文件时保留桌面端启动，但明确记录服务不可用。
 */
export async function startHangyuDevelopmentService(
  repositoryRoot: string,
  port = 8765,
): Promise<HangyuDevelopmentService | undefined> {
  const endpoint = `http://127.0.0.1:${String(port)}`
  const initial = await probe(endpoint)
  if (initial === 'healthy') {
    console.log(`desktop development: reusing ${SERVICE_NAME} at ${endpoint}`)
    return { owned: false, endpoint, async stop() {} }
  }
  if (initial === 'unexpected') throw new Error(`desktop development: port ${String(port)} is occupied by another service`)

  const serviceRoot = resolve(repositoryRoot, '..', SERVICE_NAME)
  const python = join(serviceRoot, '.venv', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python')
  const config = join(serviceRoot, 'database-server.txt')
  if (!existsSync(python) || !existsSync(config)) {
    console.warn(`desktop development: ${SERVICE_NAME} is unavailable; prepare .venv and database-server.txt in ${serviceRoot}`)
    return undefined
  }

  const logDir = join(repositoryRoot, 'apps', 'desktop', '.desktop-dev')
  mkdirSync(logDir, { recursive: true })
  const log = join(logDir, 'hangyu-backend.log')
  const output = openSync(log, 'a')
  let child: ChildProcess
  try {
    child = spawn(python, ['-m', 'uvicorn', 'api.app:app', '--host', '127.0.0.1', '--port', String(port)], {
      cwd: serviceRoot,
      env: process.env,
      stdio: ['ignore', output, output],
    })
  } finally {
    closeSync(output)
  }
  const startupError = new Promise<Error>((resolveError) => {
    child.once('error', (error) => { resolveError(error) })
  })
  for (let attempt = 0; attempt < STARTUP_ATTEMPTS; attempt += 1) {
    const status = await Promise.race([probe(endpoint), startupError])
    if (status instanceof Error) throw new Error(`desktop development: ${SERVICE_NAME} could not start; see ${log}`, { cause: status })
    if (status === 'healthy') {
      console.log(`desktop development: started ${SERVICE_NAME} at ${endpoint}; log=${log}`)
      return { owned: true, endpoint, stop: () => stopOwned(child) }
    }
    if (status === 'unexpected') {
      await stopOwned(child)
      throw new Error(`desktop development: port ${String(port)} was taken by another service`)
    }
    if (child.exitCode !== null || child.signalCode !== null) {
      throw new Error(`desktop development: ${SERVICE_NAME} exited before ready; see ${log}`)
    }
    await delay(250)
  }
  await stopOwned(child)
  throw new Error(`desktop development: ${SERVICE_NAME} did not become healthy; see ${log}`)
}
