/** 聊天文件抽屉：微信式「聊天文件」面板，含分类页签、关键词搜索、分页加载、图片缩略图与下载。 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { IconDownloadOutlineRegular, IconRefreshOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { ChatFile, MessageCategory, Room } from './model.ts'
import type { ChatSource } from './source.ts'
import { formatDay, formatSize } from './viewmodel.ts'
import css from './chat.module.css'

/** 页签顺序与文案；all 表示全部类别。 */
const TABS: readonly (MessageCategory | 'all')[] = ['all', 'image', 'document', 'audio', 'video', 'archive', 'other']
const TAB_LABELS: Readonly<Record<MessageCategory | 'all', string>> = {
  all: '全部', image: '图片', graph: '图谱', document: '文档', audio: '音频', video: '视频',
  archive: '压缩包', other: '其他',
}

interface Props {
  readonly room: Room
  readonly source: ChatSource
  readonly onDownload: (file: ChatFile) => void
  /** 图片类文件按需换取对象地址用于缩略图与灯箱。 */
  readonly onMedia: (file: ChatFile) => Promise<string>
  readonly onClose: () => void
}

/**
 * 渲染会话文件抽屉；切换页签或搜索词重新加载第一页，加载更多沿用游标翻页。
 * @param props - 当前会话、数据源与下载媒体回调。
 * @returns 文件抽屉节点。
 */
export function FilesDrawer(props: Props) {
  const { room, source } = props
  const [tab, setTab] = useState<MessageCategory | 'all'>('all')
  const [term, setTerm] = useState('')
  const [applied, setApplied] = useState('')
  const [files, setFiles] = useState<readonly ChatFile[]>([])
  const [next, setNext] = useState<number | undefined>(undefined)
  const [loading, setLoading] = useState(true)
  const [more, setMore] = useState(false)
  const [failed, setFailed] = useState(false)
  const [retry, setRetry] = useState(0)
  const [preview, setPreview] = useState<{ file: ChatFile; url: string }>()
  const lifetime = useRef<AbortController | null>(null)
  useEffect(() => {
    const life = new AbortController()
    lifetime.current = life
    return () => { life.abort() }
  }, [])
  // 第一页加载：随会话、页签、搜索词变化重置；撤回文件同样返回，仅展示为已撤回。
  useEffect(() => {
    const life = lifetime.current
    if (life === null || life.signal.aborted) return
    setLoading(true)
    setFailed(false)
    source.files(room, { q: applied, ...(tab !== 'all' && { category: tab }) }, life.signal)
      .then((result) => {
        if (life.signal.aborted) return
        setFiles(result.items)
        setNext(result.next)
        setLoading(false)
      }, () => {
        if (!life.signal.aborted) {
          setFiles([])
          setNext(undefined)
          setLoading(false)
          setFailed(true)
        }
      })
  }, [source, room, tab, applied, retry])
  const loadMore = useCallback(() => {
    const signal = lifetime.current?.signal
    if (signal === undefined || signal.aborted || next === undefined || more) return
    setMore(true)
    source.files(room, { q: applied, ...(tab !== 'all' && { category: tab }), before: next }, signal)
      .then((result) => {
        if (signal.aborted) return
        setFiles(list => [...list, ...result.items])
        setNext(result.next)
        setMore(false)
      }, () => { if (!signal.aborted) setMore(false) })
  }, [source, room, applied, tab, next, more])
  const search = useCallback(() => { setApplied(term.trim()) }, [term])
  const closePreview = useCallback(() => { setPreview(undefined) }, [])
  const openPreview = useCallback((file: ChatFile) => {
    void props.onMedia(file).then((url) => { setPreview({ file, url }) }, () => {})
  }, [props.onMedia])
  return <aside className={css.filesDrawer} aria-label="聊天文件">
    <header className={css.drawerHead}>
      <b>聊天文件</b>
      <button type="button" className={css.toolBtn} aria-label="收起文件面板" onClick={props.onClose}>✕</button>
    </header>
    <div className={css.filesTabs} role="tablist" aria-label="文件分类">
      {TABS.map(item => <button type="button" key={item} role="tab"
        aria-selected={tab === item}
        className={tab === item ? css.filesTabOn : css.filesTab}
        onClick={() => { setTab(item) }}>{TAB_LABELS[item]}</button>)}
    </div>
    <div className={css.filesSearch}>
      <input aria-label="搜索文件" placeholder="搜索文件名…" value={term} maxLength={100}
        onChange={(e) => { setTerm(e.target.value) }}
        onKeyDown={(e) => { if (e.key === 'Enter') search() }} />
      {term !== applied && <button type="button" className={css.linkBtn} onClick={search}>搜索</button>}
    </div>
    <div className={css.filesScroll}>
      {loading && <p className={css.listEmpty} role="status">正在加载文件…</p>}
      {!loading && failed && <p className={css.flowHint}><button type="button" className={css.linkBtn}
        onClick={() => { setRetry(n => n + 1) }}>
        <IconRefreshOutlineRegular size={13} /> 加载失败，重试</button></p>}
      {!loading && !failed && files.length === 0 && <p className={css.listEmpty} role="status">
        {applied === '' ? '会话中还没有文件' : '没有匹配的文件'}</p>}
      {files.map(file => <FileRow key={`${file.message_id}-${file.seq}`} file={file}
        onDownload={props.onDownload}
        onMedia={file.category === 'image' ? props.onMedia : undefined}
        onOpen={file.category === 'image' ? openPreview : undefined} />)}
      {next !== undefined && !loading && !failed && <p className={css.flowHint}>
        <button type="button" className={css.linkBtn} disabled={more} onClick={loadMore}>
          {more ? '加载中…' : '加载更早文件'}</button></p>}
    </div>
    {preview !== undefined && <div className={css.lightbox} role="dialog" aria-label="文件图片预览"
      onClick={closePreview}>
      <div className={css.lightboxBar} onClick={(e) => { e.stopPropagation() }}>
        <span className={css.lightboxName}>{preview.file.file_name}</span>
        <button type="button" className={css.linkBtn}
          onClick={() => { props.onDownload(preview.file) }}>下载</button>
        <button type="button" className={css.linkBtn} onClick={closePreview}>关闭</button>
      </div>
      <img className={css.lightboxImg} src={preview.url} alt={preview.file.file_name}
        onClick={(e) => { e.stopPropagation() }} />
    </div>}
  </aside>
}

/** 文件行：图片类别按媒体通道加载缩略图并支持灯箱，其余显示类别瓷砖；撤回文件灰显不可下载。 */
function FileRow(props: {
  readonly file: ChatFile
  readonly onDownload: (file: ChatFile) => void
  readonly onMedia: ((file: ChatFile) => Promise<string>) | undefined
  readonly onOpen: ((file: ChatFile) => void) | undefined
}) {
  const { file } = props
  const [thumb, setThumb] = useState<string>()
  const load = props.onMedia
  useEffect(() => {
    if (load === undefined || file.recalled) return
    let alive = true
    void load(file).then((next) => {
      if (alive) setThumb(next)
    }, () => {})
    return () => { alive = false }
  }, [file, load])
  const name = <span className={css.fileRowName} title={file.file_name}>{file.file_name}</span>
  const meta = <small className={css.fileRowMeta}>
    {file.recalled ? '已撤回' : `${file.sender_name} · ${formatDay(file.created_at)}`}
    {file.recalled || ` · ${formatSize(file.file_size)}`}
  </small>
  if (file.recalled) return <div className={css.fileRowOff} role="note">
    <span className={css.fileIcon} aria-hidden>✕</span>
    <span className={css.fileRowText}>{name}{meta}</span>
  </div>
  return <div className={css.fileRow}>
    {thumb !== undefined
      ? <button type="button" className={css.fileThumbWrap} aria-label={`查看 ${file.file_name}`}
        onClick={() => { props.onOpen?.(file) }}>
        <img className={css.fileThumb} src={thumb} alt={file.file_name} />
      </button>
      : <span className={css.fileIcon} aria-hidden>{TAB_LABELS[file.category].slice(0, 1)}</span>}
    <span className={css.fileRowText}>{name}{meta}</span>
    <button type="button" className={css.linkBtn} aria-label={`下载 ${file.file_name}`}
      onClick={() => { props.onDownload(file) }}>
      <IconDownloadOutlineRegular size={14} />
    </button>
  </div>
}
