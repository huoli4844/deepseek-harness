/** 设置页“日志信息”：查看宿主每日日志，并把当前日志文件上传至问题反馈。 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import {
  fetchLogFile, fetchLogFiles, uploadLogToFeedback,
  type LogFileContent, type LogFileInfo,
} from './log-source.ts'
import css from './log-settings.module.css'

/** 页面中最多显示的日志字符数；上传仍使用完整文件内容。 */
const PREVIEW_CHARS = 300_000

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

function formatTime(value: string): string {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString('zh-CN', { hour12: false })
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message.trim() !== '' ? error.message : fallback
}

function isAborted(controller: AbortController): boolean {
  return controller.signal.aborted
}

/** 原生设置中的日志查看与反馈上传分区。 */
export function LogSettings() {
  const [directory, setDirectory] = useState('')
  const [files, setFiles] = useState<readonly LogFileInfo[]>([])
  const [selected, setSelected] = useState('')
  const [content, setContent] = useState<LogFileContent>()
  const [loading, setLoading] = useState(true)
  const [fileLoading, setFileLoading] = useState(false)
  const [error, setError] = useState('')
  const [description, setDescription] = useState('')
  const [uploading, setUploading] = useState(false)
  const [status, setStatus] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const selectedRef = useRef('')
  const listCurrent = useRef<AbortController | undefined>(undefined)
  const fileCurrent = useRef<AbortController | undefined>(undefined)
  const uploadCurrent = useRef<AbortController | undefined>(undefined)

  const loadFile = useCallback((name: string) => {
    fileCurrent.current?.abort()
    const controller = new AbortController()
    fileCurrent.current = controller
    setContent(undefined)
    setFileLoading(true)
    setError('')
    void fetchLogFile(name, controller.signal).then((next) => {
      if (!isAborted(controller)) setContent(next)
    }).catch((reason: unknown) => {
      if (!isAborted(controller)) setError(errorMessage(reason, '读取日志内容失败'))
    }).finally(() => {
      if (!isAborted(controller) && fileCurrent.current === controller) setFileLoading(false)
    })
  }, [])

  useEffect(() => {
    listCurrent.current?.abort()
    fileCurrent.current?.abort()
    uploadCurrent.current?.abort()
    const controller = new AbortController()
    listCurrent.current = controller
    setLoading(true)
    setError('')
    setStatus('')
    void fetchLogFiles(controller.signal).then(async (snapshot) => {
      if (isAborted(controller)) return
      setDirectory(snapshot.directory)
      setFiles(snapshot.files)
      const next = snapshot.files.find(file => file.name === selectedRef.current) ?? snapshot.files[0]
      if (next === undefined) {
        selectedRef.current = ''
        setSelected('')
        setContent(undefined)
        return
      }
      selectedRef.current = next.name
      setSelected(next.name)
      setFileLoading(true)
      try {
        const file = await fetchLogFile(next.name, controller.signal)
        if (!isAborted(controller)) setContent(file)
      } catch (reason) {
        if (!isAborted(controller)) setError(errorMessage(reason, '读取日志内容失败'))
      } finally {
        if (!isAborted(controller)) setFileLoading(false)
      }
    }).catch((reason: unknown) => {
      if (!isAborted(controller)) {
        setFiles([])
        setContent(undefined)
        setError(errorMessage(reason, '读取日志文件列表失败'))
      }
    }).finally(() => {
      if (!isAborted(controller)) setLoading(false)
    })
    return () => { controller.abort() }
  }, [reloadKey])

  useEffect(() => () => {
    fileCurrent.current?.abort()
    uploadCurrent.current?.abort()
  }, [])

  const choose = useCallback((name: string) => {
    selectedRef.current = name
    setSelected(name)
    setStatus('')
    loadFile(name)
  }, [loadFile])

  const refresh = useCallback(() => { setReloadKey(value => value + 1) }, [])

  const changeDescription = useCallback((value: string) => { setDescription(value) }, [])

  const upload = useCallback(() => {
    if (uploading || content === undefined) return
    uploadCurrent.current?.abort()
    const controller = new AbortController()
    uploadCurrent.current = controller
    setUploading(true)
    setError('')
    setStatus('')
    void uploadLogToFeedback({ name: content.name, content: content.content, description }, controller.signal)
      .then(() => {
        if (!isAborted(controller)) {
          setStatus('日志文件已上传至问题反馈')
          setDescription('')
        }
      })
      .catch((reason: unknown) => {
        if (!isAborted(controller)) setError(errorMessage(reason, '上传日志至问题反馈失败'))
      })
      .finally(() => {
        if (!isAborted(controller)) setUploading(false)
      })
  }, [content, description, uploading])

  const truncated = content !== undefined && content.content.length > PREVIEW_CHARS
  const preview = content === undefined ? ''
    : truncated ? `…\n${content.content.slice(-PREVIEW_CHARS)}` : content.content

  return <section className={css.panel} aria-label="日志信息">
    <header className={css.header}>
      <h3 className={css.heading}>日志信息</h3>
      <p className={css.hint}>查看当前设备保存的宿主运行日志；可将选中的日志文件作为附件上传至问题反馈。</p>
    </header>
    {directory !== '' && <div className={css.directory}><span>日志目录</span><code title={directory}>{directory}</code></div>}
    <div className={css.toolbar}>
      <label className={css.label} htmlFor="workbench-log-file">日志文件</label>
      <select id="workbench-log-file" className={css.select} value={selected}
        disabled={loading || uploading || files.length === 0}
        onChange={(event) => { choose(event.target.value) }}>
        {files.length === 0
          ? <option value="">{loading ? '正在读取日志文件…' : '没有可查看的日志文件'}</option>
          : files.map(file => <option key={file.name} value={file.name}>{file.name}（{formatSize(file.size)}）</option>)}
      </select>
      <Button variant="outline" disabled={loading || uploading} onClick={refresh}>刷新</Button>
    </div>
    {error !== '' && <p className={css.error} role="alert">{error}</p>}
    {fileLoading && <p className={css.hint} role="status">正在读取日志内容…</p>}
    {content !== undefined && <div className={css.viewer}>
      <div className={css.viewerHeader}>
        <strong>{content.name}</strong>
        <span>{formatSize(content.size)} · {formatTime(content.updatedAt)}</span>
      </div>
      {truncated && <p className={css.hint}>日志较长，仅显示最近 {PREVIEW_CHARS.toLocaleString()} 个字符。</p>}
      <pre className={css.content} aria-label="日志文件内容">{preview}</pre>
    </div>}
    {content !== undefined && <div className={css.upload}>
      <label className={css.label} htmlFor="workbench-log-description">问题描述（可选）</label>
      <textarea id="workbench-log-description" className={css.textarea} value={description}
        disabled={uploading} placeholder={`不填写时默认使用“上传日志文件：${content.name}”`}
        onChange={(event) => { changeDescription(event.target.value) }} />
      <div className={css.footer}>
        <p className={css.hint} role={status !== '' ? 'status' : undefined}>{status}</p>
        <Button variant="primary" disabled={uploading} onClick={upload}>{uploading ? '上传中…' : '上传至问题反馈'}</Button>
      </div>
    </div>}
  </section>
}
