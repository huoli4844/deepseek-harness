/** 本地合成单句中文，固定程序、音色与输出格式，正文只通过标准输入传递。 */
import { spawn } from 'node:child_process'
import { mkdtemp, readFile, rmdir, unlink } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

/** 渲染端仅传形象标识，命令参数由主进程限定为普通话音色。 */
function profile(avatar: unknown) {
  switch (avatar) {
    case 'male-cartoon': return { voice: 'Eddy (中文（中国大陆）)', rate: '185' }
    case 'male-realistic': return { voice: 'Reed (中文（中国大陆）)', rate: '162' }
    case 'female-classic': return { voice: 'Flo (中文（中国大陆）)', rate: '170' }
    default: return { voice: 'Tingting', rate: '176' }
  }
}

/** 同一桌面只合成一句，打断、退出或超时后清理临时音频。 */
export function createAvatarSpeech() {
  let active: AbortController | undefined
  const cancel = () => { active?.abort() }
  async function synthesize(text: unknown, avatar?: unknown): Promise<Uint8Array | null> {
    if (process.platform !== 'darwin' || typeof text !== 'string' || !text.trim() || text.length > 256) return null
    cancel()
    const job = new AbortController()
    active = job
    const signal = AbortSignal.any([job.signal, AbortSignal.timeout(8000)])
    const dir = await mkdtemp(join(tmpdir(), 'yuanshu-speech-'))
    const path = join(dir, 'speech.wav')
    try {
      signal.throwIfAborted()
      const ok = await new Promise<boolean>((resolve) => {
        const { voice, rate } = profile(avatar)
        const child = spawn('/usr/bin/say', ['-v', voice, '-r', rate, '--file-format=WAVE', '--data-format=LEI16@22050', '-o', path, '-f', '-'],
          { stdio: ['pipe', 'ignore', 'ignore'], signal })
        child.on('error', () => { /* 等待进程关闭再清理音频。 */ })
        child.once('close', (code) => { resolve(code === 0) })
        child.stdin.on('error', () => { job.abort() })
        child.stdin.end(text.replaceAll('[[', ''))
      })
      if (!ok || signal.aborted) return null
      return new Uint8Array(await readFile(path, { signal }))
    } catch { return null }
    finally {
      if (active === job) active = undefined
      await unlink(path).catch(() => {})
      await rmdir(dir).catch(() => {})
    }
  }
  return { cancel, synthesize }
}
