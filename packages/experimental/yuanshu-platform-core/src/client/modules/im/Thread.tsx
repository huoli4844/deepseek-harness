/** 单会话容器：持有本端消息窗口、草稿与成员抽屉状态，编排同步、发送、撤回和已读推进。 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { IconFolderOpenOutlineRegular, IconUsersOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { randomUUID } from '@deepseek-ai/dsh-util-crypto'
import type { ActionInput, Line, Person, Room, WindowState } from './model.ts'
import type { ChatSource } from './source.ts'
import { listSavedFiles, loadCachedState, nativeFiles, recordSavedFile, saveCachedState } from './chat-store.ts'
import { downloadStrategy } from './viewmodel.ts'
import { Avatar } from './Avatar.tsx'
import { FilesDrawer } from './FilesDrawer.tsx'
import { GroupAvatar } from './GroupAvatar.tsx'
import { MembersDrawer } from './MembersDrawer.tsx'
import { ThreadView } from './ThreadView.tsx'
import css from './chat.module.css'

interface Props {
  readonly room: Room
  readonly source: ChatSource
  readonly userId: number
  /** 会话状态变化后通知面板刷新列表（未读、预览、置顶等）。 */
  readonly onChanged: () => void
  /** 宿主注入的原生文件操作；桌面端存在，Web 端缺省。 */
  readonly fileActions?: unknown
  /** 聊天文件夹配置路径；空串表示用系统下载目录。 */
  readonly chatFolder?: string
}

/**
 * 编排单个会话的实时同步与全部写操作；卸载时取消在途请求。
 * @param props - 当前会话与面板回调。
 * @returns 会话线程节点。
 */
export function Thread(props: Props) {
  const { room, source, userId, onChanged } = props
  const [state, setState] = useState<WindowState>()
  const [failed, setFailed] = useState(false)
  const [older, setOlder] = useState(false)
  const [retry, setRetry] = useState(0)
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')
  const [members, setMembers] = useState<readonly Person[]>([])
  const [directory, setDirectory] = useState<readonly Person[]>([])
  const [drawer, setDrawer] = useState(false)
  const [filesOpen, setFilesOpen] = useState(false)
  const [quotedId, setQuotedId] = useState<string>()
  const quote = state?.items.find(row => row.message_id === quotedId && !row.recalled)
  const mediaEpoch = useRef(0)
  const imageCache = useRef(new Map<string, string>()).current
  const [atOpen, setAtOpen] = useState(false)
  const [candidates, setCandidates] = useState<readonly Person[]>([])
  // 粘贴/拖入的待发送附件：先在输入框上方预览，点发送后才上传。
  const [pending, setPending] = useState<readonly File[]>([])
  const attempt = useRef({ value: '', key: '' })
  const current = useRef<WindowState | undefined>(undefined)
  const readAt = useRef(0)
  const bottom = useRef(true)
  // 加载失败自动重试：连续失败轮数与待触发的退避定时器。
  const loadRetry = useRef(0)
  const loadTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  // 当前状态是否来自本地快照：与服务端水位冲突时丢弃重拉，不算加载失败。
  const seeded = useRef(false)
  const lifetime = useRef<AbortController | null>(null)
  useEffect(() => {
    const life = new AbortController()
    lifetime.current = life
    return () => {
      life.abort()
      for (const url of imageCache.values()) URL.revokeObjectURL(url)
      imageCache.clear()
    }
  }, [imageCache])
  useEffect(() => {
    const life = new AbortController()
    async function load() {
      // 快照只作增量起点，确认撤回和成员期之前不展示正文，也不发送已读。
      if (current.current === undefined) {
        const cached = await loadCachedState(room.membership_id)
        if (cached !== undefined && !life.signal.aborted) {
          current.current = cached
          seeded.current = true
        }
      }
      life.signal.throwIfAborted()
      let snapshot = current.current
      const first = snapshot?.items[0]
      if (older && snapshot && first) {
        const batch = await source.older(room, first.seq, life.signal)
        snapshot = { ...snapshot, items: [...batch, ...snapshot.items] }
        bottom.current = false
      }
      const next = await source.sync(room, snapshot, life.signal)
      if (life.signal.aborted) return
      if (snapshot && snapshot.version !== next.version) {
        mediaEpoch.current++
        const kept = new Set(next.items.filter(row => !row.recalled).map(row => row.message_id))
        for (const [id, url] of imageCache) {
          if (kept.has(id)) continue
          URL.revokeObjectURL(url)
          imageCache.delete(id)
        }
      }
      current.current = next
      setState(next)
      setFailed(false)
      loadRetry.current = 0
      seeded.current = false
      void saveCachedState(room.membership_id, next)
      if (older) setOlder(false)
    }
    void load().catch((error: unknown) => {
      if (life.signal.aborted) return
      if (seeded.current) {
        // 本地快照与服务端对不上（跳号等）：丢弃快照立即全量重拉，不算加载失败。
        seeded.current = false
        current.current = undefined
        setState(undefined)
        setRetry(n => n + 1)
        return
      }
      setState(undefined)
      setFailed(true)
      // 后端端口转发偶发瞬时拒连，不能只靠用户手动重试：指数退避自动拉起，最多 3 次；日志保留真实错误便于排查。
      console.warn('im: 消息加载失败', error)
      const round = loadRetry.current + 1
      loadRetry.current = round
      if (round <= 3) {
        loadTimer.current = setTimeout(() => {
          if (!life.signal.aborted) setRetry(n => n + 1)
        }, round * 3000)
      }
    })
    return () => {
      life.abort()
      if (loadTimer.current !== null) {
        clearTimeout(loadTimer.current)
        loadTimer.current = null
      }
    }
  }, [source, room, retry, older, imageCache])
  // 打开或窗口聚焦时自动推进已读，最小化与后台标签页不推进，避免假已读。
  useEffect(() => {
    const through = state?.next
    if (through === undefined || readAt.current >= through || document.hidden || !document.hasFocus()) return
    readAt.current = through
    void source.read(room, through, lifetime.current?.signal ?? new AbortController().signal)
      .then(onChanged, () => {})
  }, [source, room, state, onChanged])
  // 成员与通讯录用于消息头像兜底：后台有些消息 sender_avatar 为空，按发送者 id 回退到成员头像。
  useEffect(() => {
    const life = new AbortController()
    void source.members(room, life.signal).then(setMembers, () => { setMembers([]) })
    void source.directory(life.signal).then(setDirectory, () => { setDirectory([]) })
    return () => { life.abort() }
  }, [source, room])
  const historyRef = useRef<HTMLDivElement>(null)
  // 消息流内容包裹层：高度变化（图片异步加载、新消息、撤回）时若仍吸底则补滚到最新。
  const contentRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = historyRef.current
    if (el !== null && bottom.current) el.scrollTop = el.scrollHeight
  }, [state])
  useEffect(() => {
    const el = historyRef.current
    const inner = contentRef.current
    if (el === null || inner === null || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => {
      if (bottom.current) el.scrollTop = el.scrollHeight
    })
    observer.observe(inner)
    return () => { observer.disconnect() }
  }, [state])
  // 用户翻历史时停止自动吸底；重新接近底部后恢复，保证新消息仍会滚到最新位置。
  const onHistoryScroll = useCallback(() => {
    const el = historyRef.current
    if (el === null) return
    bottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 48
  }, [])
  const finish = useCallback(() => {
    setSending(false)
    setUploading(false)
  }, [])
  const bump = useCallback(() => {
    loadRetry.current = 0
    setRetry(n => n + 1)
  }, [])
  const guard = useCallback((): AbortSignal | undefined => {
    const signal = lifetime.current?.signal
    if (signal === undefined || signal.aborted) return undefined
    return signal
  }, [])
  // 附件串行队列：粘贴/拖拽可能一次进入多个文件，逐个上传；用 ref 锁防同帧重复启动。
  const pendingFiles = useRef<File[]>([])
  const uploadBusy = useRef(false)
  const upload = useCallback((file: File) => {
    pendingFiles.current.push(file)
    if (uploadBusy.current) return
    uploadBusy.current = true
    const next = () => {
      const target = pendingFiles.current.shift()
      if (target === undefined) {
        uploadBusy.current = false
        setUploading(false)
        return
      }
      setUploading(true)
      setError('')
      const signal = guard()
      if (signal === undefined) {
        pendingFiles.current = []
        uploadBusy.current = false
        setUploading(false)
        return
      }
      void source.upload(room, target, randomUUID(), signal).then(() => {
        bottom.current = true
        bump()
        onChanged()
        next()
      }, () => {
        setError('附件发送未确认，请重试')
        next()
      })
    }
    next()
  }, [guard, source, room, bump, onChanged])
  const send = useCallback(() => {
    const signal = guard()
    if (signal === undefined || sending) return
    const hasText = draft.trim() !== ''
    if (!hasText && pending.length === 0) return
    if (hasText) {
      if (attempt.current.value !== draft) attempt.current = { value: draft, key: randomUUID() }
      setSending(true)
      setError('')
      const key = attempt.current.key
      // 服务端要求 mentions 与正文实际出现的 @名字 一一对应，发送时从草稿反推；私聊不允许提及。
      const mentions = room.kind === 'direct' ? [] : candidates
        .filter(person => draft.includes('@' + person.name)).map(person => person.id)
      void source.send(room, draft, key, quote?.message_id ?? '', mentions, signal).then(() => {
        attempt.current = { value: '', key: '' }
        bottom.current = true
        setDraft('')
        setQuotedId(undefined)
        setAtOpen(false)
        bump()
        onChanged()
      }, () => {
        setError('发送未确认，请检查后重试')
      }).finally(finish)
    }
    pending.forEach((file) => { upload(file) })
    setPending([])
  }, [guard, draft, sending, pending, upload, source, room, quote, candidates, bump, onChanged, finish])
  const addPending = useCallback((files: readonly File[]) => {
    setPending(list => [...list, ...files])
  }, [])
  const removePending = useCallback((at: number) => {
    setPending(list => list.filter((_, idx) => idx !== at))
  }, [])
  // 消息与文件页签共用下载通道：桌面端把文件静默落盘到配置的聊天文件夹并登记路径，Web 端走浏览器下载。
  const native = nativeFiles(props.fileActions)
  const strategy = downloadStrategy(native !== undefined, props.chatFolder ?? '')
  const [saved, setSaved] = useState<Readonly<Record<string, string>>>({})
  useEffect(() => {
    let alive = true
    void listSavedFiles(room.id).then((entries) => {
      if (!alive) return
      setSaved(Object.fromEntries(entries.map(entry => [entry.message_id, entry.path])))
    }, () => {})
    return () => { alive = false }
  }, [room.id])
  const download = useCallback((target: { message_id: string; file_name?: string | undefined }) => {
    const signal = guard()
    if (signal === undefined) return
    void (async () => {
      try {
        const blob = await source.download(room, target.message_id, signal)
        if (strategy.kind === 'browser' || native === undefined) {
          const url = URL.createObjectURL(blob)
          const anchor = document.createElement('a')
          anchor.href = url
          anchor.download = target.file_name ?? '附件'
          anchor.click()
          URL.revokeObjectURL(url)
          return
        }
        const name = target.file_name ?? '附件'
        const result = await native.save({
          url: '', name, mediaType: blob.type || '',
          read: () => Promise.resolve(blob),
        }, 'download', strategy.directory === undefined ? {} : { directory: strategy.directory })
        if (result.status === 'saved' && result.path !== undefined) {
          setSaved(prev => ({ ...prev, [target.message_id]: result.path as string }))
          await recordSavedFile({
            message_id: target.message_id, room_id: room.id, file_name: name,
            path: result.path, saved_at: Date.now(),
          })
        }
      } catch {
        setError('附件下载失败，请重试')
      }
    })()
  }, [guard, source, room, strategy, native])
  // 用系统默认软件打开附件：已落盘直接打开；未落盘先落盘（走 download 同款通道）再打开。
  // Web 端或原生不支持时回退为下载。
  const openFile = useCallback((target: { message_id: string; file_name?: string | undefined }) => {
    const bridge = native
    const openPath = bridge?.openPath?.bind(bridge)
    if (bridge === undefined || openPath === undefined) { download(target); return }
    const existing = saved[target.message_id]
    if (existing !== undefined) {
      void openPath(existing).then((result) => {
        if (!result.ok) setError('打开文件失败，请尝试下载')
      }, () => { setError('打开文件失败，请尝试下载') })
      return
    }
    const signal = guard()
    if (signal === undefined) return
    void (async () => {
      try {
        const blob = await source.download(room, target.message_id, signal)
        const name = target.file_name ?? '附件'
        const directory = strategy.kind === 'native' ? strategy.directory : undefined
        const result = await bridge.save({
          url: '', name, mediaType: blob.type || '',
          read: () => Promise.resolve(blob),
        }, 'download', directory === undefined ? {} : { directory })
        if (result.status !== 'saved' || result.path === undefined) return
        setSaved(prev => ({ ...prev, [target.message_id]: result.path as string }))
        await recordSavedFile({
          message_id: target.message_id, room_id: room.id, file_name: name,
          path: result.path, saved_at: Date.now(),
        })
        const opened = await openPath(result.path)
        if (!opened.ok) setError('打开文件失败，请尝试下载')
      } catch {
        setError('文件打开失败，请重试')
      }
    })()
  }, [native, saved, download, guard, source, room, strategy])
  const recall = useCallback((line: Line) => {
    const signal = guard()
    if (signal === undefined) return
    void source.recall(room, line.message_id, signal).then(() => {
      bump()
      onChanged()
    }, () => {
      setError('撤回未确认，请重试')
    })
  }, [guard, source, room, bump, onChanged])
  const act = useCallback((input: ActionInput) => {
    const signal = guard()
    if (signal === undefined) return
    void source.act(room, input, signal).then(() => {
      bump()
      onChanged()
    }, () => {
      setError('操作未确认，请重试')
    })
  }, [guard, source, room, bump, onChanged])
  const loadMembers = useCallback(() => {
    const signal = guard()
    if (signal === undefined) return
    void source.members(room, signal).then(setMembers, () => { setMembers([]) })
    void source.directory(signal).then((list) => { setDirectory(list) }, () => { setDirectory([]) })
  }, [guard, source, room])
  const toggleMembers = useCallback(() => {
    setDrawer(!drawer)
    setFilesOpen(false)
    if (!drawer) loadMembers()
  }, [drawer, loadMembers])
  const closeDrawer = useCallback(() => { setDrawer(false) }, [])
  const toggleFiles = useCallback(() => {
    setFilesOpen(!filesOpen)
    setDrawer(false)
  }, [filesOpen])
  const closeFiles = useCallback(() => { setFilesOpen(false) }, [])
  const loadOlder = useCallback(() => { setOlder(true) }, [])
  const pickQuote = useCallback((line: Line) => { setQuotedId(line.message_id) }, [])
  const clearQuote = useCallback(() => { setQuotedId(undefined) }, [])
  // 输入 @ 后拉取成员供选人浮层；图片消息与文件页签缩略图共用媒体通道。
  const openAt = useCallback(() => {
    if (room.kind === 'direct') return
    setAtOpen(true)
    const signal = guard()
    if (signal === undefined) return
    void source.members(room, signal).then(setCandidates, () => { setCandidates([]) })
  }, [guard, source, room])
  const closeAt = useCallback(() => { setAtOpen(false) }, [])
  const pickMention = useCallback((person: Person) => {
    const at = draft.lastIndexOf('@')
    setDraft(at >= 0 ? `${draft.slice(0, at)}@${person.name} ` : `${draft}@${person.name} `)
    setAtOpen(false)
  }, [draft])
  const image = useCallback((target: { message_id: string }) => {
    const cached = imageCache.get(target.message_id)
    if (cached !== undefined) return Promise.resolve(cached)
    const signal = guard()
    if (signal === undefined) return Promise.reject(new Error('unmounted'))
    const epoch = mediaEpoch.current
    return source.download(room, target.message_id, signal).then((blob) => {
      if (epoch !== mediaEpoch.current) throw new Error('stale')
      signal.throwIfAborted()
      const url = URL.createObjectURL(blob)
      imageCache.set(target.message_id, url)
      return url
    })
  }, [guard, source, room, imageCache])
  // 聚合头像与成员抽屉各自拉取成员；头像侧带缓存，抽屉侧保持实时。
  const groupMembers = useCallback((target: Room) =>
    source.members(target, new AbortController().signal), [source])
  return <section className={css.thread}>
    <header className={css.threadHead}>
      {room.kind === 'direct'
        ? <Avatar name={room.name} src={room.avatar} />
        : <GroupAvatar room={room} load={groupMembers} />}
      <div className={css.threadTitle}>
        <b>{room.name}</b>
        {room.kind !== 'direct' && <small>{room.count} 人</small>}
      </div>
      <button type="button" className={filesOpen ? css.toolBtnOn : css.toolBtn} aria-label="聊天文件"
        aria-pressed={filesOpen} onClick={toggleFiles}>
        <IconFolderOpenOutlineRegular size={15} /></button>
      <button type="button" className={drawer ? css.toolBtnOn : css.toolBtn} aria-label="会话成员与管理"
        aria-pressed={drawer} onClick={toggleMembers}>
        <IconUsersOutlineRegular size={15} /></button>
    </header>
    <div className={css.threadMain}>
      <div className={css.threadFlow}>
        <ThreadView room={room} state={state} failed={failed} hasOlder={(state?.items[0]?.seq ?? 0) > room.first_seq}
          olderLoading={older} draft={draft} sending={sending} uploading={uploading} error={error} userId={userId}
          savedPaths={saved} historyRef={historyRef} onHistoryScroll={onHistoryScroll} contentRef={contentRef}
          quote={quote} onDraft={setDraft} onSend={send} onFile={upload} onDownload={download}
          onRecall={recall} onError={setError}
          pending={pending} onPending={addPending} onRemovePending={removePending}
          atMenu={atOpen} candidates={candidates} onAt={openAt} onPickMention={pickMention} onCloseAt={closeAt}
          members={members} directory={directory}
          onMedia={image} onOpenFile={openFile}
          onQuote={pickQuote} onCancelQuote={clearQuote}
          onOlder={loadOlder}
          onRetry={bump} />
      </div>
      {filesOpen && <FilesDrawer key={state?.version} room={room} source={source} onDownload={download}
        onMedia={image} onClose={closeFiles} />}
      {drawer && <MembersDrawer room={room} members={members} loading={members.length === 0}
        userId={userId} directory={directory} onClose={closeDrawer} onAct={act} />}
    </div>
  </section>
}
