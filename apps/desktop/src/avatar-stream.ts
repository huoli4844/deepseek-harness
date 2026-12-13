/** 管理本地语音子进程与单句生命周期，只通过管道收发，不开放网络服务。 */
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'

declare const __AVATAR_WORKER__: string

/** 固定本机运行环境，缺少依赖时让调用端使用系统音色。 */
export function createAvatarStream(script = typeof __AVATAR_WORKER__ === 'string' ? __AVATAR_WORKER__ : '') {
  const root = join(homedir(), '.dsh', 'avatar-tts')
  const python = join(root, 'venv/bin/python')
  const model = join(root, 'model')
  let worker: ChildProcessWithoutNullStreams | undefined
  let active: { emit: (pcm: Uint8Array) => void; resolve: (ok: boolean) => void } | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  let ready = false
  function finish(ok: boolean) {
    clearTimeout(timer)
    active?.resolve(ok)
    active = undefined
  }
  function close() {
    const child = worker
    worker = undefined
    ready = false
    finish(false)
    child?.kill()
  }
  function deadline() {
    clearTimeout(timer)
    timer = setTimeout(close, ready ? 10_000 : 40_000)
  }
  function warm() {
    if (worker || process.platform !== 'darwin' || !script || !existsSync(python) || !existsSync(join(model, 'model.safetensors'))) return
    const child = spawn(python, ['-I', '-u', '-c', script, model], {
      env: { HOME: homedir(), HF_HUB_OFFLINE: '1', TRANSFORMERS_OFFLINE: '1', TOKENIZERS_PARALLELISM: 'false' },
    })
    worker = child
    deadline()
    const failed = () => { if (worker === child) close() }
    child.stderr.resume()
    child.on('error', failed).on('exit', failed)
    child.stdin.on('error', failed)
    createInterface({ input: child.stdout }).on('line', (line) => {
      if (worker !== child) return
      if (line === 'ready') { ready = true; if (active) deadline(); else clearTimeout(timer); return }
      if (!active) return
      if (line === 'end' || line === 'error') { finish(line === 'end'); return }
      if (!line.startsWith('pcm:')) return
      deadline()
      try { active.emit(Buffer.from(line.slice(4), 'base64')) } catch { close() }
    })
  }
  function stream(text: unknown, avatar: unknown, emit: (pcm: Uint8Array) => void): Promise<boolean> {
    if (typeof text !== 'string' || !text.trim() || text.length > 256 || active) return Promise.resolve(false)
    warm()
    if (!worker) return Promise.resolve(false)
    const reply = Promise.withResolvers<boolean>()
    active = { emit, resolve: reply.resolve }
    deadline()
    worker.stdin.write(JSON.stringify({ text: text.replace(/\s+/gu, ' '), avatar: typeof avatar === 'string' ? avatar : '' }) + '\n')
    return reply.promise
  }
  return { stream, warm, close, cancel: () => { if (active) close() } }
}
