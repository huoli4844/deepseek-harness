/** 工作群内嵌 DS Bot 对话面板：经宿主同源代理访问 DS Bot 本地 API。 */
import { useCallback, useEffect, useRef, useState } from 'react'
import type { WorkbenchT } from '../../app/page-api.ts'
import css from '../../app/Workbench.module.css'

/** 宿主代理前缀之后的 DS Bot 版本路径。 */
const BRIDGE = '/yuanshu-workbench/ds-bot/v1'

interface Bot { readonly id: string; readonly name: string }
interface Line { readonly id: string; readonly mine: boolean; readonly text: string }

function record(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null ? value as Record<string, unknown> : {}
}

function str(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

/** 兼容不同条目的结构，尽量取出可见文本。 */
function textOf(value: unknown): string {
  const item = record(value)
  const direct = str(item.text) || str(item.content) || str(item.body)
  if (direct !== '') return direct
  const blocks = item.blocks ?? item.parts
  if (Array.isArray(blocks)) return blocks.map(part => str(record(part).text)).filter(part => part !== '').join('')
  return ''
}

function botsOf(payload: unknown): readonly Bot[] {
  const box = record(payload)
  const rows = Array.isArray(payload) ? payload : Array.isArray(box.bots) ? box.bots : Array.isArray(box.items) ? box.items : []
  return rows.map((row) => {
    const item = record(row)
    return { id: str(item.id), name: str(item.name) || str(item.id) }
  }).filter(bot => bot.id !== '')
}

function linesOf(payload: unknown): readonly Line[] {
  const box = record(payload)
  const rows = Array.isArray(box.items) ? box.items : Array.isArray(payload) ? payload : []
  return rows.map((row, index) => ({
    id: `line-${String(index)}`, mine: str(record(row).role) === 'user', text: textOf(row),
  })).filter(line => line.text !== '')
}

/** 解析一帧 SSE，返回事件名与文本增量。 */
function frameOf(raw: string): { readonly event: string; readonly chunk: string } {
  const event = /^event:\s*(.+)$/mu.exec(raw)?.[1]?.trim() ?? ''
  const data = /^data:\s*(.+)$/mu.exec(raw)?.[1]
  if (data === undefined) return { event, chunk: '' }
  try {
    const item = record(JSON.parse(data))
    return { event, chunk: str(item.delta) || str(item.text) }
  } catch {
    return { event, chunk: '' }
  }
}

/** 渲染工作群内的 DS Bot 对话面板。 */
export function DsBotPanel({ t }: { readonly t: WorkbenchT }) {
  const [bots, setBots] = useState<readonly Bot[]>([])
  const [active, setActive] = useState('')
  const [lines, setLines] = useState<readonly Line[]>([])
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const streaming = useRef<AbortController | null>(null)

  const fail = useCallback((cause: unknown) => {
    setError(cause instanceof Error ? cause.message : String(cause))
  }, [])

  const load = useCallback(async (botId: string): Promise<void> => {
    const answer = await fetch(`${BRIDGE}/bots/${encodeURIComponent(botId)}/messages`, { headers: { accept: 'application/json' } })
    if (!answer.ok) throw new Error(`HTTP ${String(answer.status)}`)
    setLines(linesOf(await answer.json()))
  }, [])

  useEffect(() => {
    let alive = true
    fetch(`${BRIDGE}/bots`, { headers: { accept: 'application/json' } })
      .then(async (answer) => {
        if (!answer.ok) throw new Error(`HTTP ${String(answer.status)}`)
        const list = botsOf(await answer.json())
        if (!alive) return
        setBots(list)
        setActive(current => current === '' ? (list[0]?.id ?? '') : current)
      })
      .catch((cause: unknown) => { if (alive) fail(cause) })
    return () => { alive = false }
  }, [fail])

  useEffect(() => {
    if (active === '') return
    setLines([])
    setError('')
    void load(active).catch(fail)
  }, [active, fail, load])

  useEffect(() => () => { streaming.current?.abort() }, [])

  const send = async (): Promise<void> => {
    const text = draft.trim()
    if (text === '' || active === '' || busy) return
    setDraft('')
    setBusy(true)
    setError('')
    setLines(current => [...current, { id: `local-${String(Date.now())}`, mine: true, text }])
    const controller = new AbortController()
    streaming.current = controller
    try {
      const answer = await fetch(`${BRIDGE}/bots/${encodeURIComponent(active)}/messages`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'text/event-stream' },
        body: JSON.stringify({ text, stream: true }),
        signal: controller.signal,
      })
      if (!answer.ok || answer.body === null) throw new Error(`HTTP ${String(answer.status)}`)
      const reader = answer.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''
      let live = ''
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })
        let cut = buffer.indexOf('\n\n')
        while (cut >= 0) {
          const raw = buffer.slice(0, cut)
          buffer = buffer.slice(cut + 2)
          cut = buffer.indexOf('\n\n')
          const { event, chunk } = frameOf(raw)
          if (chunk !== '') {
            live += chunk
            const shown = live
            setLines(current => [...current.filter(line => line.id !== 'live'), { id: 'live', mine: false, text: shown }])
          }
          if (event === 'run.completed' || event === 'run.failed' || event === 'run.stopped') {
            buffer = ''
            break
          }
        }
      }
      await load(active)
    } catch (cause) {
      if (!controller.signal.aborted) {
        fail(cause)
        await load(active).catch(() => undefined)
      }
    } finally {
      streaming.current = null
      setBusy(false)
    }
  }

  return (
    <div className={css.dsBotPanel}>
      <div className={css.dsBotHead}>
        <strong>{t('groups.botChatTitle')}</strong>
        <select value={active} disabled={busy || bots.length === 0}
          onChange={(event) => { setActive(event.currentTarget.value) }}>
          {bots.map(bot => <option key={bot.id} value={bot.id}>{bot.name}</option>)}
        </select>
      </div>
      <div className={css.dsBotChat}>
        {lines.length === 0
          ? <p className={css.dsBotHint}>{t('groups.botChatEmpty')}</p>
          : lines.map(line => (
            <div key={line.id} className={line.mine ? `${css.dsBotLine} ${css.dsBotMine}` : css.dsBotLine}>
              {line.text}
            </div>
          ))}
      </div>
      {error !== '' && <p className={css.dsBotHint}>{t('groups.botChatUnavailable')}（{error}）</p>}
      <div className={css.dsBotComposer}>
        <textarea rows={2} maxLength={8000} value={draft} disabled={busy || active === ''}
          placeholder={t('groups.botChatPlaceholder')}
          onChange={(event) => { setDraft(event.currentTarget.value) }}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey) {
              event.preventDefault()
              void send()
            }
          }} />
        <button type="button" disabled={busy || draft.trim() === '' || active === ''}
          onClick={() => { void send() }}>
          {t('groups.botChatSend')}
        </button>
      </div>
    </div>
  )
}
