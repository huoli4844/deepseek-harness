/** 独立的员工聊天面板，持有本端游标和草稿，卸载时取消请求，不读写助手历史。 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { randomUUID } from '@deepseek-ai/dsh-util-crypto'
import type { Room, WindowState } from './model.ts'
import { createChatSource } from './source.ts'
import css from './chat.module.css'

const stamp = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hour12: false })

/** 同源代理不升级套接字。先订阅更新，再刷新索引，超时时也对账。 */
export function ChatPanel() {
  const [source] = useState(createChatSource)
  const [rooms, setRooms] = useState<Room[]>([])
  const [selected, choose] = useState('')
  const back = useCallback(() => { choose('') }, [])
  const [status, setStatus] = useState('正在加载会话…')
  const [revision, refresh] = useState(0)
  useEffect(() => {
    const life = new AbortController()
    const signal = life.signal
    let retry: ReturnType<typeof setTimeout>
    let request = 0
    function update() {
      const turn = ++request
      void source.list(signal).then((rows) => {
        if (signal.aborted || turn !== request) return
        setRooms(rows)
        setStatus(rows.length ? '' : '暂无可用会话')
        refresh(n => n + 1)
      }, () => {
        if (signal.aborted || turn !== request) return
        setRooms([])
        setStatus('暂时无法同步，请检查登录状态和聊天权限')
      })
    }
    function watch() {
      if (signal.aborted) return
      void source.wait(signal).then(watch, () => {
        if (!signal.aborted) retry = setTimeout(watch, 10000)
      })
      update()
    }
    watch()
    window.addEventListener('focus', update, { signal })
    window.addEventListener('online', update, { signal })
    document.addEventListener('visibilitychange', update, { signal })
    return () => { life.abort(); clearTimeout(retry) }
  }, [source])
  const room = rooms.find(item => item.membership_id === selected)
  return <section className={css.panel}>
    {status && <p role="status">{status}</p>}
    {!room && rooms.map(item => <button type="button" key={item.membership_id} className={css.item}
      onClick={() => { choose(item.membership_id) }}><strong>{item.name}</strong>
      {item.unread > 0 && <b>{item.unread} 条未读</b>}<span>{item.preview}</span></button>)}
    {room && <Thread key={room.membership_id} room={room} source={source} revision={revision}
      back={back} />}
  </section>
}

interface Props {
  readonly room: Room
  readonly source: ReturnType<typeof createChatSource>
  readonly revision: number
  readonly back: () => void
}

function Thread({ room, source, revision, back }: Props) {
  const [state, setState] = useState<WindowState>()
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [failed, setFailed] = useState(false)
  const [retry, setRetry] = useState(0)
  const [error, setError] = useState('')
  const [older, setOlder] = useState(false)
  const history = useRef<HTMLDivElement>(null)
  const attempt = useRef({ value: '', key: '' })
  const lifetime = useRef<AbortController | null>(null)
  const current = useRef<WindowState | undefined>(undefined)
  const bottom = useRef(true)
  useEffect(() => {
    const life = new AbortController()
    lifetime.current = life
    return () => { life.abort() }
  }, [])
  useEffect(() => {
    const request = new AbortController()
    const signal = request.signal
    async function load() {
      let snapshot = current.current
      const first = snapshot?.items[0]
      if (older && snapshot && first) {
        const batch = await source.older(room, first.seq, signal)
        snapshot = { ...snapshot, items: [...batch, ...snapshot.items] }
        bottom.current = false
      }
      const next = await source.sync(room, snapshot, signal)
      if (signal.aborted) return
      current.current = next
      setState(next)
      setFailed(false)
      if (older) setOlder(false)
    }
    void load().catch(() => { if (!signal.aborted) { setState(undefined); setFailed(true) } })
    return () => { request.abort() }
  }, [source, room, revision, retry, older])
  useEffect(() => {
    const el = history.current
    if (el && bottom.current) el.scrollTop = el.scrollHeight
  }, [state])
  function send() {
    const signal = lifetime.current?.signal
    if (!draft.trim() || sending || !signal) return
    if (attempt.current.value !== draft) attempt.current = { value: draft, key: randomUUID() }
    setSending(true)
    setError('')
    void source.send(room, draft, attempt.current.key, signal).then(() => {
      if (signal.aborted) return
      attempt.current = { value: '', key: '' }
      bottom.current = true
      setDraft('')
      setRetry(n => n + 1)
    }, () => { if (!signal.aborted) setError('发送未确认，请检查后重试') })
      .finally(() => { if (!signal.aborted) setSending(false) })
  }
  function mark() {
    const signal = lifetime.current?.signal
    if (!signal || !state || document.hidden || !document.hasFocus()) return
    void source.read(room, state.next, signal).catch(() => { if (!signal.aborted) setError('已读状态同步失败') })
  }
  return <>
    <div className={css.bar}><button type="button" onClick={back}>返回会话</button><strong>{room.name}</strong>
      {state && room.read_seq < state.next && <button type="button" onClick={mark}>标为已读</button>}</div>
    <div ref={history} className={css.history} onScroll={(e) => {
      const el = e.currentTarget
      bottom.current = el.scrollTop + el.clientHeight >= el.scrollHeight - 1
    }}>
      {failed && <button type="button" onClick={() => { setRetry(n => n + 1) }}>加载失败，重试</button>}
      {(state?.items[0]?.seq ?? 0) > room.first_seq && <button type="button" disabled={older}
        onClick={() => { setOlder(true) }}>查看更早消息</button>}
      {state?.items.map(item => <article key={item.message_id}><small>{item.sender_name} · {stamp.format(new Date(item.created_at))}</small>
        <p>{item.recalled ? '消息已撤回' : item.file_name ?? item.content}</p></article>)}
    </div>
    {error && <p role="alert">{error}</p>}
    <div className={css.bar}><textarea aria-label="消息内容" disabled={sending} value={draft} maxLength={4000}
      onChange={(e) => { setDraft(e.target.value) }} placeholder="输入消息…" />
    <button type="button" disabled={sending || !draft.trim()} onClick={send}>{sending ? '发送中…' : '发送'}</button></div>
  </>
}
