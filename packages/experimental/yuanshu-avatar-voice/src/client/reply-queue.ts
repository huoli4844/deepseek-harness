/** 协调可见回答与顺序播报，只消费完整的句子，不接触麦克风和会话。 */
import { sentences } from './sentences.ts'

/** 实时阶段保留未闭合的标记和尾句，终稿只补未播放部分。 */
export function createReplyQueue(play: (part: string, next?: string) => Promise<void>, fail: (error: unknown) => void) {
  const spoken: string[] = []
  let pending: string[] = []
  let running = Promise.resolve()
  let closed = false
  async function drain() {
    while (pending.length && !closed) {
      const part = pending.shift()
      if (!part) break
      spoken.push(part)
      await play(part, pending[0])
    }
  }
  function update(value: string, final: boolean) {
    const end = final ? value.length : value.search(/[^。！？；!?\n]*$/u)
    if (!end) return
    const raw = value.slice(0, end)
    if (!final && /<|`|\[|\]|https?:|\|/iu.test(raw)) return
    const parts = sentences(raw)
    let common = 0
    while (common < spoken.length && parts[common] === spoken[common]) common++
    if (!final && common < spoken.length) return
    pending = parts.slice(common)
    if (pending.length) running = running.then(drain).catch((error: unknown) => { closed = true; fail(error) })
  }
  return {
    preview: (value: string) => { if (!closed) update(value, false) },
    async finish(value: string) {
      if (!value) { closed = true; return false }
      update(value, true)
      await running
      closed = true
      return spoken.length > 0
    },
  }
}
