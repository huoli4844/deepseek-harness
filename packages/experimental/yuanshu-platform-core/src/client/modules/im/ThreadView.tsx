/** 消息流与输入区展示：气泡、附件卡片、引用条、右键操作菜单与日期分隔。 */
import { useCallback, useState } from 'react'
import { IconRefreshOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { Line, Room, WindowState } from './model.ts'
import { Avatar } from './Avatar.tsx'
import { ComposerTools } from './ComposerTools.tsx'
import { categoryLabel, formatClock, formatDay, formatSize, quoteSummary, sameDay } from './viewmodel.ts'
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
  /** 表情包面板点击表情后直接发送的通道。 */
  readonly onSendText: (text: string) => void
  readonly onFile: (file: File) => void
  /** 输入工具（截图/语音）失败时向上报告，由线程错误条展示。 */
  readonly onError: (message: string) => void
  readonly onDownload: (line: Line) => void
  readonly onRecall: (line: Line) => void
  readonly onQuote: (line: Line) => void
  readonly onCancelQuote: () => void
  readonly onOlder: () => void
  readonly onRetry: () => void
}

/**
 * 渲染消息历史与输入区；自己的消息靠右展示，消息右键弹出微信式操作菜单。
 * @param props - 线程数据与回调。
 * @returns 消息区节点。
 */
export function ThreadView(props: Props) {
  const items = props.state?.items ?? []
  const [menu, setMenu] = useState<{ line: Line; x: number; y: number }>()
  const closeMenu = useCallback(() => { setMenu(undefined) }, [])
  return <>
    {props.room.notice !== '' && <p className={css.notice} role="note">公告：{props.room.notice}</p>}
    <div className={css.history}>
      {props.failed && <p className={css.flowHint}><button type="button" className={css.linkBtn}
        onClick={props.onRetry}><IconRefreshOutlineRegular size={13} /> 加载失败，重试</button></p>}
      {props.hasOlder && <p className={css.flowHint}><button type="button" className={css.linkBtn}
        disabled={props.olderLoading} onClick={props.onOlder}>查看更早消息</button></p>}
      {items.map((line, at) => message(line, at > 0 ? items[at - 1] : undefined, props, setMenu))}
      {items.length === 0 && !props.failed && <p className={css.emptyFlow} role="status">还没有消息，发第一条吧</p>}
    </div>
    {props.error !== '' && <p className={css.errorLine} role="alert">{props.error}</p>}
    <div>
      {props.quote !== undefined && <div className={css.composerQuote} role="note">
        <span className={css.composerQuoteText}>
          引用 {props.quote.sender_name}：{quoteSummary(props.quote)}</span>
        <button type="button" className={css.quoteCancel} aria-label="取消引用"
          onClick={props.onCancelQuote}>×</button>
      </div>}
      <div className={css.composer}>
        <textarea className={css.inputArea} aria-label="消息内容" placeholder="输入消息…" maxLength={4000}
          disabled={props.sending} value={props.draft} rows={4}
          onChange={(e) => { props.onDraft(e.target.value) }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); props.onSend() }
          }} />
        <div className={css.composerFoot}>
          <ComposerTools draft={props.draft} uploading={props.uploading} onDraft={props.onDraft}
            onSendText={props.onSendText} onFile={props.onFile} onError={props.onError} />
          <button type="button" className={css.sendBtn} disabled={props.sending || props.draft.trim() === ''}
            onClick={props.onSend}>{props.sending ? '发送中…' : '发送'}</button>
        </div>
      </div>
    </div>
    {menu !== undefined && <MessageMenu line={menu.line} mine={menu.line.sender_id === props.userId}
      x={menu.x} y={menu.y} onDownload={props.onDownload} onRecall={props.onRecall}
      onQuote={props.onQuote} onClose={closeMenu} />}
  </>
}

function message(line: Line, previous: Line | undefined, props: Props,
  setMenu: (menu: { line: Line; x: number; y: number }) => void) {
  if (line.recalled) return <p key={line.message_id} className={css.recall} role="note">
    {line.sender_name} 撤回了一条消息</p>
  const divider = previous === undefined || !sameDay(previous.created_at, line.created_at)
  const mine = line.sender_id === props.userId
  const attachment = line.file_name !== undefined && line.file_name !== ''
  const stamp = `${formatDay(line.created_at)} ${formatClock(line.created_at)}`
  return <>
    {divider && <p key={`${line.message_id}-day`} className={css.dayDiv}>{formatDay(line.created_at)}</p>}
    <article key={line.message_id} className={mine ? css.msgMine : css.msg}
      onContextMenu={(e) => { e.preventDefault(); setMenu({ line, x: e.clientX, y: e.clientY }) }}>
      <Avatar name={line.sender_name} />
      <div className={css.msgBody}>
        <p className={css.msgMeta}>{mine ? '我' : line.sender_name}</p>
        {attachment && <FileCard line={line} onDownload={props.onDownload} />}
        {!attachment && <div className={mine ? css.bubbleMine : css.bubble}
          title={stamp}>
          {line.reply_content !== undefined && <span className={css.quoteRef} role="note">
            {line.reply_content}</span>}
          <span className={css.bubbleText}>{line.content}</span>
        </div>}
      </div>
    </article>
  </>
}

/** 微信式消息右键菜单：复制、引用回复、另存为与撤回，按消息类型与归属动态生成。 */
export function MessageMenu(props: {
  readonly line: Line
  readonly mine: boolean
  readonly x: number
  readonly y: number
  readonly onDownload: (line: Line) => void
  readonly onRecall: (line: Line) => void
  readonly onQuote: (line: Line) => void
  readonly onClose: () => void
}) {
  const { line, mine, onClose } = props
  const attachment = line.file_name !== undefined && line.file_name !== ''
  const finish = () => { onClose() }
  return <>
    <div className={css.menuBackdrop} onClick={onClose}
      onContextMenu={(e) => { e.preventDefault(); onClose() }} />
    <div className={css.menu} role="menu" aria-label="消息操作" style={{ left: props.x, top: props.y }}>
      {!attachment && line.content !== '' && <button type="button" role="menuitem" className={css.menuItem}
        onClick={() => { void navigator.clipboard.writeText(line.content).then(finish, finish) }}>复制</button>}
      <button type="button" role="menuitem" className={css.menuItem}
        onClick={() => { props.onQuote(line); finish() }}>引用回复</button>
      {attachment && <button type="button" role="menuitem" className={css.menuItem}
        onClick={() => { props.onDownload(line); finish() }}>另存为</button>}
      {mine && <button type="button" role="menuitem" className={css.menuItem}
        onClick={() => { props.onRecall(line); finish() }}>撤回</button>}
    </div>
  </>
}

/** 附件消息卡片：展示类别、文件名与大小，点击按钮经数据层下载。 */
function FileCard(props: { readonly line: Line; readonly onDownload: (line: Line) => void }) {
  return <div className={css.fileCard}>
    <span className={css.fileIcon} aria-hidden>{categoryLabel(props.line).slice(0, 1)}</span>
    <span className={css.fileText}>
      <b className={css.fileName}>{props.line.file_name}</b>
      <small className={css.fileSize}>{categoryLabel(props.line)}
        {props.line.file_size !== undefined && ` · ${formatSize(props.line.file_size)}`} · 点击下载</small>
    </span>
    <button type="button" className={css.linkBtn} aria-label={`下载 ${props.line.file_name}`}
      onClick={() => { props.onDownload(props.line) }}>下载</button>
  </div>
}
