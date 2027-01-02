/** 消息流与输入区展示：气泡、图片预览、语音播放、附件卡片、引用条、右键操作菜单、@ 选人与日期分隔。 */
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ClipboardEvent, DragEvent, RefObject } from 'react'
import { IconRefreshOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { Line, Person, Room, WindowState } from './model.ts'
import { Avatar } from './Avatar.tsx'
import { ComposerTools } from './ComposerTools.tsx'
import { Lightbox } from './Lightbox.tsx'
import { categoryLabel, formatClock, formatDay, formatDivider, formatSize, isImageLine, isVideoLine, isVoice, mediaItems, needsDivider, quoteSummary } from './viewmodel.ts'
import css from './chat.module.css'

interface Props {
  readonly room: Room
  readonly state: WindowState | undefined
  readonly failed: boolean
  readonly hasOlder: boolean
  readonly olderLoading: boolean
  readonly draft: string
  readonly sending: boolean
  readonly uploading: boolean
  readonly error: string
  readonly userId: number
  /** 当前引用回复的目标消息，空表示无引用。 */
  readonly quote: Line | undefined
  readonly onDraft: (value: string) => void
  readonly onSend: () => void
  readonly onFile: (file: File) => void
  /** 粘贴/拖入的待发送附件：先预览，点发送后统一发出。 */
  readonly pending: readonly File[]
  readonly onPending: (files: readonly File[]) => void
  readonly onRemovePending: (at: number) => void
  /** 输入工具（截图/语音）失败时向上报告，由线程错误条展示。 */
  readonly onError: (message: string) => void
  /** 已落盘登记的附件路径，键为消息标识；有记录的文件卡片显示「已保存」。 */
  readonly savedPaths?: Readonly<Record<string, string>> | undefined
  readonly onDownload: (line: Line) => void
  /** 用系统默认软件打开附件（桌面端）；缺省回退为下载。 */
  readonly onOpenFile?: ((line: Line) => void) | undefined
  readonly onRecall: (line: Line) => void
  readonly onQuote: (line: Line) => void
  readonly onCancelQuote: () => void
  readonly onOlder: () => void
  readonly onRetry: () => void
  /** 输入 @ 后请求打开选人浮层并加载成员。 */
  readonly atMenu: boolean
  readonly candidates: readonly Person[]
  /** 回退头像来源：会话成员与通讯录（消息自身没带 sender_avatar 时使用）。 */
  readonly members?: readonly Person[] | undefined
  readonly directory?: readonly Person[] | undefined
  readonly onAt: () => void
  readonly onPickMention: (person: Person) => void
  readonly onCloseAt: () => void
  /** 图片与语音等媒体消息按需换取对象地址，实现缩略图、灯箱与语音播放。 */
  readonly onMedia: (line: Line) => Promise<string>
  /** 消息流滚动容器 ref：线程层用它在新消息与进入会话时滚到最新位置。 */
  readonly historyRef?: RefObject<HTMLDivElement | null>
  /** 消息流滚动回调：线程层据此判断是否仍在底部，避免翻历史时被拽回。 */
  readonly onHistoryScroll?: () => void
  /** 消息流内容包裹层 ref：线程层用 ResizeObserver 监听内容高度变化补滚（图片异步加载撑高等）。 */
  readonly contentRef?: RefObject<HTMLDivElement | null>
}

/**
 * 渲染消息历史与输入区；自己的消息靠右展示，消息右键弹出微信式操作菜单。
 * @param props - 线程数据与回调。
 * @returns 消息区节点。
 */
export function ThreadView(props: Props) {
  const items = props.state?.items ?? []
  // 同一条消息可能因发送时未带头像而缺 sender_avatar；向上取最近一条带图消息，再回退成员/通讯录头像。
  const avatarOf = useMemo(() => {
    const bySender = new Map<number, string>()
    for (const line of items) if (line.sender_avatar !== '') bySender.set(line.sender_id, line.sender_avatar)
    const known = new Map<number, string>()
    for (const person of [...props.candidates, ...props.members ?? [], ...props.directory ?? []]) {
      if (person.avatar !== '') known.set(person.id, person.avatar)
    }
    return (line: Line): string => line.sender_avatar !== ''
      ? line.sender_avatar
      : (bySender.get(line.sender_id) ?? known.get(line.sender_id) ?? '')
  }, [items, props.candidates, props.members, props.directory])
  const [menu, setMenu] = useState<{ line: Line; x: number; y: number }>()
  // 预览状态：当前媒体在「图片+视频」序列中的下标与已解析的对象地址。
  const [preview, setPreview] = useState<{ index: number; url: string; id: string }>()
  const menuLine = menu && items.find(row => row.message_id === menu.line.message_id && !row.recalled)
  const closeMenu = useCallback(() => { setMenu(undefined) }, [])
  const closePreview = useCallback(() => { setPreview(undefined) }, [])
  const media = useMemo(() => mediaItems(items), [items])
  // 切换序列项时懒加载该媒体地址；加载完成前保持上一张视图不出错。
  const showMedia = useCallback((index: number, url?: string) => {
    const target = media[index]
    if (target === undefined) return
    if (url !== undefined) { setPreview({ index, url, id: target.line.message_id }); return }
    setPreview(undefined)
    props.onMedia(target.line).then((next) => {
      setPreview(current => current === undefined || current.index === index ? { index, url: next, id: target.line.message_id } : current)
    }, () => {})
  }, [media, props.onMedia])
  // 打开：直接带已解析地址的项；视频气泡也走这里（首次需异步解析）。
  const openPreview = useCallback((target: Line, url?: string) => {
    const index = media.findIndex(entry => entry.line.message_id === target.message_id)
    if (index < 0) return
    if (url !== undefined) { setPreview({ index, url, id: target.message_id }); return }
    props.onMedia(target).then((next) => { setPreview({ index, url: next, id: target.message_id }) }, () => {})
  }, [media, props.onMedia])
  const downloadPreview = useCallback(() => {
    const target = preview === undefined ? undefined : media[preview.index]
    if (target !== undefined && !target.line.recalled) props.onDownload(target.line)
  }, [preview, media, props.onDownload])
  const switchMedia = useCallback((next: number) => { showMedia(next) }, [showMedia])
  const mentionQuery = (() => {
    const at = props.draft.lastIndexOf('@')
    return at >= 0 ? props.draft.slice(at + 1) : ''
  })()
  const mentionList = props.atMenu
    ? props.candidates.filter(person => person.id !== props.userId && person.name.includes(mentionQuery))
    : []
  const canMention = props.room.kind !== 'direct'
  // 粘贴或拖入的文件先进入待发送预览区，点发送后才上传；粘贴文本不受影响。
  const [dragging, setDragging] = useState(false)
  const pasteFiles = useCallback((event: ClipboardEvent<HTMLTextAreaElement>) => {
    const files = Array.from(event.clipboardData.items)
      .filter(entry => entry.kind === 'file')
      .map(entry => entry.getAsFile())
      .filter(file => file !== null)
    if (files.length === 0) return
    event.preventDefault()
    props.onPending(files)
  }, [props.onPending])
  const dragOver = useCallback((event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setDragging(true)
  }, [])
  const dragLeave = useCallback(() => { setDragging(false) }, [])
  const dropFiles = useCallback((event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setDragging(false)
    props.onPending(Array.from(event.dataTransfer.files))
  }, [props.onPending])
  return <>
    {props.room.notice !== '' && <p className={css.notice} role="note">公告：{props.room.notice}</p>}
    <div className={css.history} ref={props.historyRef} onScroll={props.onHistoryScroll}>
      <div className={css.historyInner} ref={props.contentRef}>
        {props.failed && <p className={css.flowHint}><button type="button" className={css.linkBtn}
          onClick={props.onRetry}><IconRefreshOutlineRegular size={13} /> 加载失败，重试</button></p>}
        {props.hasOlder && <p className={css.flowHint}><button type="button" className={css.linkBtn}
          disabled={props.olderLoading} onClick={props.onOlder}>查看更早消息</button></p>}
        {items.map((line, at) => message(line, at > 0 ? items[at - 1] : undefined, props, setMenu, openPreview, avatarOf))}
        {items.length === 0 && !props.failed && <p className={css.emptyFlow} role="status">还没有消息，发第一条吧</p>}
      </div>
    </div>
    {props.error !== '' && <p className={css.errorLine} role="alert">{props.error}</p>}
    <div>
      <div className={dragging ? css.composerDrag : css.composer}
        onDragOver={dragOver} onDragLeave={dragLeave} onDrop={dropFiles}>
        {dragging && <span className={css.dragHint} role="status">松开鼠标发送文件</span>}
        {props.quote !== undefined && <div className={css.composerQuote} role="note">
          <span className={css.composerQuoteText}>
            引用 {props.quote.sender_name}：{quoteSummary(props.quote)}</span>
          <button type="button" className={css.quoteCancel} aria-label="取消引用"
            onClick={props.onCancelQuote}>×</button>
        </div>}
        {props.pending.length > 0 && <div className={css.pendingStrip} role="list" aria-label="待发送附件">
          {props.pending.map((file, at) => <PendingCard key={`${file.name}-${file.size}-${at}`}
            file={file} at={at} onRemove={props.onRemovePending} />)}
        </div>}
        <textarea className={css.inputArea} aria-label="消息内容" placeholder="输入消息…" maxLength={4000}
          disabled={props.sending} value={props.draft} rows={4}
          onPaste={pasteFiles}
          onChange={(e) => {
            const value = e.target.value
            props.onDraft(value)
            if (canMention && value.endsWith('@') && !props.draft.endsWith('@')) props.onAt()
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); props.onSend() }
          }} />
        <div className={css.composerFoot}>
          <ComposerTools draft={props.draft} uploading={props.uploading} onDraft={props.onDraft}
            onFile={props.onFile} onError={props.onError} />
          <button type="button" className={css.sendBtn}
            disabled={props.sending || props.uploading || (props.draft.trim() === '' && props.pending.length === 0)}
            onClick={props.onSend}>{props.sending || props.uploading ? '发送中…' : '发送'}</button>
        </div>
        {canMention && props.atMenu && mentionList.length > 0 && <div className={css.mentionPanel} role="listbox" aria-label="选择提醒的人">
          {mentionList.map(person => <button type="button" key={person.id} role="option" aria-selected={false}
            className={css.mentionRow} onClick={() => { props.onPickMention(person) }}>
            <Avatar name={person.name} src={person.avatar} />
            <span className={css.mentionText}>
              <b>@{person.name}</b>
              <small>{person.department}{person.position !== '' && ` · ${person.position}`}</small>
            </span>
          </button>)}
        </div>}
        {canMention && props.atMenu && <div className={css.menuBackdrop} onClick={props.onCloseAt} />}
      </div>
    </div>
    {menu && menuLine && <MessageMenu line={menuLine} mine={menuLine.sender_id === props.userId}
      clockOffset={props.state?.clockOffset}
      x={menu.x} y={menu.y} onDownload={props.onDownload} onOpenFile={props.onOpenFile}
      onRecall={props.onRecall} onQuote={props.onQuote} onClose={closeMenu} />}
    {preview && media[preview.index]?.line.message_id === preview.id && <Lightbox title={media[preview.index]?.line.file_name ?? '图片'}
      url={preview.url} kind={media[preview.index]?.kind} items={media} index={preview.index}
      onSwitch={switchMedia}
      onDownload={downloadPreview} onClose={closePreview} />}
  </>
}

function message(line: Line, previous: Line | undefined, props: Props,
  setMenu: (menu: { line: Line; x: number; y: number }) => void,
  openPreview: (target: Line, url?: string) => void,
  avatarOf: (line: Line) => string) {
  if (line.recalled) return <p key={line.message_id} className={css.recall} role="note">
    {line.sender_name} 撤回了一条消息</p>
  const divider = needsDivider(previous?.created_at, line.created_at)
  const mine = line.sender_id === props.userId
  const attachment = line.file_name !== undefined && line.file_name !== ''
  const voice = attachment && isVoice(line)
  const picture = attachment && !voice && isImageLine(line)
  const video = attachment && !voice && !picture && isVideoLine(line)
  // 私聊与微信一致不展示气泡上方人名，群聊保留。
  const meta = props.room.kind !== 'direct'
    ? <p className={css.msgMeta}>{mine ? '我' : line.sender_name}</p>
    : null
  const stamp = `${formatDay(line.created_at)} ${formatClock(line.created_at)}`
  return <Fragment key={line.message_id}>
    {divider && <TimeDivider stamp={line.created_at} />}
    <article className={mine ? css.msgMine : css.msg}
      onContextMenu={(e) => { e.preventDefault(); setMenu({ line, x: e.clientX, y: e.clientY }) }}>
      <Avatar name={line.sender_name} src={avatarOf(line)} />
      <div className={css.msgBody}>
        {meta}
        {picture && <ImageBubble line={line} mine={mine} load={props.onMedia}
          onOpen={openPreview} onDownload={props.onDownload} />}
        {voice && <VoiceBubble line={line} mine={mine} load={props.onMedia}
          onDownload={props.onDownload} />}
        {video && <VideoBubble line={line} mine={mine} load={props.onMedia} onOpen={openPreview}
          onDownload={props.onDownload} />}
        {attachment && !picture && !voice && !video && <FileCard line={line} savedPath={props.savedPaths?.[line.message_id]}
          onDownload={props.onDownload} onOpen={props.onOpenFile} />}
        {!attachment && <div className={mine ? css.bubbleMine : css.bubble}
          title={stamp}>
          {line.reply_content !== undefined && <span className={css.quoteRef} role="note">
            {line.reply_content}</span>}
          <span className={css.bubbleText}>{line.content}</span>
        </div>}
      </div>
    </article>
  </Fragment>
}

/** 从文件名解析录音秒数（客户端录音命名为「语音消息 Ns 时间.webm」），解析不出回退空串。 */
function voiceSeconds(name: string) {
  const match = /语音消息\s*(\d+)\s*s/i.exec(name)
  return match === null ? '' : `${match[1]}″`
}

/** 微信式消息右键菜单：复制、引用回复、另存为与撤回，按消息类型与归属动态生成。 */
export function MessageMenu(props: {
  readonly line: Line
  readonly mine: boolean
  readonly clockOffset?: number | undefined
  readonly x: number
  readonly y: number
  readonly onDownload: (line: Line) => void
  /** 用系统默认软件打开附件（桌面端）；缺省回退为下载。 */
  readonly onOpenFile?: ((line: Line) => void) | undefined
  readonly onRecall: (line: Line) => void
  readonly onQuote: (line: Line) => void
  readonly onClose: () => void
}) {
  const { line, mine, onClose } = props
  const deadline = Date.parse(line.created_at) + 5 * 60_000 - (props.clockOffset ?? 0)
  const [expired, setExpired] = useState(false)
  useEffect(() => {
    const remaining = deadline - Date.now()
    if (!mine || !Number.isFinite(remaining) || remaining <= 0) return
    setExpired(false)
    const timer = setTimeout(() => { setExpired(true) }, remaining)
    return () => { clearTimeout(timer) }
  }, [deadline, mine])
  const attachment = line.file_name !== undefined && line.file_name !== ''
  const finish = () => { onClose() }
  return <>
    <div className={css.menuBackdrop} onClick={onClose}
      onContextMenu={(e) => { e.preventDefault(); onClose() }} />
    <div className={css.menu} role="menu" aria-label="消息操作" style={{ left: props.x, top: props.y }}>
      {attachment && props.onOpenFile !== undefined && <button type="button" role="menuitem" className={css.menuItem}
        onClick={() => { props.onOpenFile?.(line); finish() }}>用默认应用打开</button>}
      {!attachment && line.content !== '' && <button type="button" role="menuitem" className={css.menuItem}
        onClick={() => { void navigator.clipboard.writeText(line.content).then(finish, finish) }}>复制</button>}
      <button type="button" role="menuitem" className={css.menuItem}
        onClick={() => { props.onQuote(line); finish() }}>引用回复</button>
      {attachment && <button type="button" role="menuitem" className={css.menuItem}
        onClick={() => { props.onDownload(line); finish() }}>另存为</button>}
      {mine && !expired && !line.recalled && Date.now() < deadline && <button type="button" role="menuitem" className={css.menuItem}
        onClick={() => { props.onRecall(line); finish() }}>撤回</button>}
    </div>
  </>
}

/** 微信式时间分隔条：默认按今天/昨天/日期简写，点击在完整年月日时分与简写间切换。 */
export function TimeDivider(props: { readonly stamp: string }) {
  const [full, setFull] = useState(false)
  const toggle = useCallback(() => { setFull(value => !value) }, [])
  const label = full
    ? `${formatDay(props.stamp)} ${formatClock(props.stamp)}`
    : formatDivider(props.stamp)
  return <p className={css.dayDiv}>
    <button type="button" className={css.dayBtn}
      title={full ? '点击切换为简写时间' : '点击显示完整年月日'}
      onClick={toggle}>{label}</button>
  </p>
}

/** 文件扩展名到徽章标签与底色的映射，未命中回退类别首字与中性灰蓝。 */
const FILE_BADGES: Readonly<Record<string, readonly [string, string]>> = {
  pdf: ['PDF', '#e5484d'],
  doc: ['DOC', '#2f6fd0'], docx: ['DOC', '#2f6fd0'],
  xls: ['XLS', '#1f9d55'], xlsx: ['XLS', '#1f9d55'], csv: ['CSV', '#1f9d55'],
  ppt: ['PPT', '#e2622b'], pptx: ['PPT', '#e2622b'],
  zip: ['ZIP', '#e8a33d'], rar: ['RAR', '#e8a33d'], '7z': ['7Z', '#e8a33d'], tar: ['TAR', '#e8a33d'], gz: ['GZ', '#e8a33d'],
  mp3: ['AUD', '#8b5cf6'], m4a: ['AUD', '#8b5cf6'], wav: ['AUD', '#8b5cf6'], amr: ['AUD', '#8b5cf6'],
  ogg: ['AUD', '#8b5cf6'], aac: ['AUD', '#8b5cf6'], webm: ['AUD', '#8b5cf6'],
  png: ['IMG', '#3b9d8f'], jpg: ['IMG', '#3b9d8f'], jpeg: ['IMG', '#3b9d8f'], gif: ['IMG', '#3b9d8f'], webp: ['IMG', '#3b9d8f'],
  txt: ['TXT', '#7a8699'], md: ['MD', '#7a8699'], json: ['JSON', '#7a8699'],
}

function fileBadge(name: string, fallback: string): { label: string; color: string } {
  const ext = name.includes('.') ? (name.split('.').pop() ?? '').toLowerCase() : ''
  const known = FILE_BADGES[ext]
  if (known !== undefined) return { label: known[0], color: known[1] }
  if (ext === '') return { label: fallback.slice(0, 1) || '件', color: '#5b6b82' }
  return { label: ext.slice(0, 4).toUpperCase(), color: '#5b6b82' }
}

/** 微信式文件徽章：折角纸张 SVG + 白色类型标签，颜色随扩展名区分。 */
function FileBadge(props: { readonly name: string; readonly fallback: string }) {
  const { label, color } = fileBadge(props.name, props.fallback)
  return <svg className={css.msgFileBadge} width={42} height={52} viewBox="0 0 42 52" aria-hidden>
    <path d="M4 0h21l13 13v35a4 4 0 0 1-4 4H4a4 4 0 0 1-4-4V4a4 4 0 0 1 4-4z" fill={color} />
    <path d="M25 0l13 13H29a4 4 0 0 1-4-4V0z" fill="#fff" fillOpacity={0.38} />
    <text x={20} y={36} textAnchor="middle" fontSize={label.length > 3 ? 9.5 : 12}
      fontWeight={700} fill="#fff">{label}</text>
  </svg>
}

/** 微信式文件卡片：文件名与大小居左、类型徽章居右，整卡点击即下载。 */
function FileCard(props: {
  readonly line: Line
  readonly savedPath?: string | undefined
  readonly onDownload: (line: Line) => void
  readonly onOpen?: ((line: Line) => void) | undefined
}) {
  const open = props.onOpen
  const name = props.line.file_name ?? ''
  return <button type="button" className={css.msgFile}
    aria-label={`下载 ${name}`}
    title={open === undefined ? '点击下载' : '点击下载，双击用默认应用打开（右键可另存为）'}
    onClick={() => { props.onDownload(props.line) }}
    onDoubleClick={(event) => {
      // 双击时浏览器会先派发两次 click，第二次下载已被 click 处理，这里只补打开动作。
      event.preventDefault()
      if (open !== undefined) open(props.line)
    }}>
    <span className={css.msgFileInfo}>
      <span className={css.msgFileTitle}>{name}</span>
      <span className={css.msgFileMeta}>
        {props.line.file_size !== undefined && `${formatSize(props.line.file_size)} · `}{categoryLabel(props.line)}
        {props.savedPath !== undefined && <span className={css.savedTag} title={props.savedPath}>已保存</span>}
      </span>
    </span>
    <FileBadge name={props.line.file_name ?? ''} fallback={categoryLabel(props.line)} />
  </button>
}

/** 图片消息气泡：按需换取缩略图，加载失败回退文件卡片，点击打开灯箱。 */
function ImageBubble(props: {
  readonly line: Line
  readonly mine: boolean
  readonly load: (line: Line) => Promise<string>
  readonly onOpen: (line: Line, url: string) => void
  readonly onDownload: (line: Line) => void
}) {
  const [url, setUrl] = useState<string>()
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let alive = true
    props.load(props.line).then((next) => {
      if (alive) setUrl(next)
    }, () => {
      if (alive) setFailed(true)
    })
    return () => { alive = false }
  }, [props.load, props.line])
  if (failed) return <FileCard line={props.line} onDownload={props.onDownload} />
  // 缩略图按钮自身 overflow 裁剪圆角，尾巴挂在外层容器上才不会被裁掉。
  const tail = props.mine ? css.imgTailMine : css.imgTailThem
  if (url === undefined) return <span className={tail}>
    <span className={css.imgPending} role="img" aria-label="图片加载中">…</span>
  </span>
  return <span className={tail}>
    <button type="button" className={css.imgThumbWrap} aria-label={`查看图片 ${props.line.file_name ?? ''}`}
      onClick={() => { props.onOpen(props.line, url) }}>
      <img className={css.imgThumb} src={url} alt={props.line.file_name ?? '图片消息'} />
    </button>
  </span>
}

/** 语音消息气泡：微信式时长 + 喇叭，点击播放/暂停；时长优先取文件名，缺省时从音频元数据读取。 */
function VoiceBubble(props: {
  readonly line: Line
  readonly mine: boolean
  readonly load: (line: Line) => Promise<string>
  readonly onDownload: (line: Line) => void
}) {
  const [failed, setFailed] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [seconds, setSeconds] = useState(() => voiceSeconds(props.line.file_name ?? ''))
  const audio = useRef<HTMLAudioElement | null>(null)
  useEffect(() => {
    let alive = true
    let media: string | undefined
    props.load(props.line).then((next) => {
      if (!alive) {
        URL.revokeObjectURL(next)
        return
      }
      media = next
      const el = new Audio(next)
      audio.current = el
      if (voiceSeconds(props.line.file_name ?? '') === '' && Number.isFinite(el.duration)) {
        setSeconds(`${Math.max(1, Math.round(el.duration))}″`)
      }
      el.onloadedmetadata = () => {
        if (Number.isFinite(el.duration)) {
          setSeconds(`${Math.max(1, Math.round(el.duration))}″`)
          return
        }
        // MediaRecorder 产出的 webm 无时长元数据（duration=Infinity），跳到末尾触发服务端探测。
        el.currentTime = 1e101
      }
      // 探测后 duration 变为真实值，回零避免播放从结尾开始。
      el.ontimeupdate = () => {
        if (Number.isFinite(el.duration) && el.duration > 0) {
          setSeconds(`${Math.max(1, Math.round(el.duration))}″`)
          el.ontimeupdate = null
          el.currentTime = 0
        }
      }
      el.onended = () => { setPlaying(false) }
    }, () => {
      if (alive) setFailed(true)
    })
    return () => {
      alive = false
      audio.current?.pause()
      if (media !== undefined) URL.revokeObjectURL(media)
    }
  }, [props.load, props.line])
  if (failed) return <FileCard line={props.line} onDownload={props.onDownload} />
  const toggle = () => {
    const el = audio.current
    if (el === null) return
    if (playing) {
      el.pause()
      setPlaying(false)
    } else {
      void el.play().then(() => { setPlaying(true) }, () => { setPlaying(false) })
    }
  }
  return <button type="button"
    className={`${props.mine ? css.voiceMine : css.voiceThem} ${playing ? css.voiceOn : ''}`.trim()}
    title={stampOf(props.line)} aria-label={playing ? `停止播放语音 ${seconds}` : `播放语音 ${seconds}`}
    aria-pressed={playing} onClick={toggle}>
    <span className={css.voiceTime}>{seconds === '' ? '语音' : seconds}</span>
    <HornIcon />
  </button>
}

/** 视频消息气泡：圆角封面 + 播放图标，点击打开媒体查看器（首次打开时懒加载对象地址）。 */
function VideoBubble(props: {
  readonly line: Line
  readonly mine: boolean
  readonly load: (line: Line) => Promise<string>
  readonly onOpen: (line: Line, url?: string) => void
  readonly onDownload: (line: Line) => void
}) {
  const [url, setUrl] = useState<string>()
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let alive = true
    props.load(props.line).then((next) => {
      if (alive) setUrl(next)
    }, () => {
      if (alive) setFailed(true)
    })
    return () => { alive = false }
  }, [props.load, props.line])
  if (failed) return <FileCard line={props.line} onDownload={props.onDownload} />
  const tail = props.mine ? css.imgTailMine : css.imgTailThem
  if (url === undefined) return <span className={tail}>
    <span className={css.videoPending} role="img" aria-label="视频加载中">
      <span className={css.videoPlayBadge}><PlayIcon /></span>
    </span>
  </span>
  return <span className={tail}>
    <button type="button" className={css.videoWrap} aria-label={`播放视频 ${props.line.file_name ?? ''}`}
      title={stampOf(props.line)} onClick={() => { props.onOpen(props.line, url) }}>
      <video className={css.videoThumb} src={url} muted playsInline preload="metadata"
        onLoadedMetadata={(event) => {
          // 部分容器首帧停在 0 秒呈黑屏，轻微前移确保封面可见。
          const el = event.currentTarget
          if (Number.isFinite(el.duration) && el.duration > 0.1) el.currentTime = 0.1
        }} />
      <span className={css.videoPlayBadge} aria-hidden>
        <PlayIcon />
      </span>
    </button>
  </span>
}

/** 播放三角图标。 */
function PlayIcon() {
  return <svg width={26} height={26} viewBox="0 0 24 24" fill="none" aria-hidden>
    <circle cx="12" cy="12" r="11" fill="rgba(0, 0, 0, 0.45)" />
    <path d="M9.5 7.5v9l7-4.5-7-4.5z" fill="#fff" />
  </svg>
}

/** 喇叭声波图标：微信语音气泡样式，播放时声弧闪动。 */
function HornIcon() {
  return <svg className={css.voiceHorn} width={18} height={15} viewBox="0 0 26 20" fill="none" aria-hidden>
    <path d="M1 7v6h4.5l6 5V2l-6 5H1z" fill="currentColor" />
    <path className={css.voiceArc} d="M15.5 6c1.7 2.3 1.7 5.7 0 8" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" />
    <path className={css.voiceArc} d="M19.5 3.5c2.9 3.7 2.9 9.3 0 13" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" />
  </svg>
}

/** 待发送附件卡片：图片显示缩略图，其他文件显示扩展名瓷砖，可单独移除。 */
function PendingCard(props: {
  readonly file: File
  readonly at: number
  readonly onRemove: (at: number) => void
}) {
  const [thumb, setThumb] = useState<{ url: string; kind: 'image' | 'video' }>()
  useEffect(() => {
    const type = props.file.type.toLowerCase()
    const kind = type.startsWith('image/') ? 'image'
      : type.startsWith('video/') || /\.(mp4|mov|m4v|webm|mkv)$/i.test(props.file.name) ? 'video'
        : undefined
    if (kind === undefined) { setThumb(undefined); return }
    const url = URL.createObjectURL(props.file)
    setThumb({ url, kind })
    return () => { URL.revokeObjectURL(url) }
  }, [props.file])
  return <span className={css.pendingCard} role="listitem">
    {thumb?.kind === 'image'
      ? <img className={css.pendingThumb} src={thumb.url} alt={props.file.name} />
      : thumb?.kind === 'video'
        ? <span className={css.pendingVideoWrap}>
          <video className={css.pendingThumb} src={thumb.url} muted playsInline preload="metadata"
            onLoadedMetadata={(event) => {
              const el = event.currentTarget
              if (Number.isFinite(el.duration) && el.duration > 0.1) el.currentTime = 0.1
            }} />
          <span className={css.pendingPlay} aria-hidden><PlayIcon /></span>
        </span>
        : <span className={css.pendingIcon} aria-hidden>
          {props.file.name.split('.').pop()?.toUpperCase().slice(0, 4) ?? '文件'}
        </span>}
    <span className={css.pendingName} title={props.file.name}>{props.file.name}</span>
    <button type="button" className={css.quoteCancel} aria-label={`移除 ${props.file.name}`}
      onClick={() => { props.onRemove(props.at) }}>×</button>
  </span>
}

/** 语音气泡悬停标题：复用日期 + 时钟格式。 */
function stampOf(line: Line) {
  return `${formatDay(line.created_at)} ${formatClock(line.created_at)}`
}
