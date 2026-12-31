/** 微信式输入工具条：表情、表情包、发送文件、截图与语音输入五个入口及对应面板。 */
import { useCallback, useEffect, useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import { IconCubeOutlineRegular, IconFolderOpenOutlineRegular, IconMicrophoneOutlineRegular, IconScreenshotOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { emojiCategories, stickers } from './emoji.ts'
import css from './chat.module.css'

interface Props {
  readonly draft: string
  readonly uploading: boolean
  readonly onDraft: (value: string) => void
  /** 表情包面板点击表情后直接作为消息发送。 */
  readonly onSendText: (text: string) => void
  readonly onFile: (file: File) => void
  /** 工具能力不可用或用户取消时向上报告，复用线程错误条展示。 */
  readonly onError: (message: string) => void
}

/** 文件名时间戳：yyyyMMdd-HHmmss，用于截图与语音消息命名。 */
function fileStamp() {
  const now = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`
}

/**
 * 渲染输入区底部工具行；表情与表情包弹出上方面板，截图经屏幕捕获，语音经麦克风录制。
 * @param props - 草稿与文件发送回调。
 * @returns 工具行节点。
 */
export function ComposerTools(props: Props) {
  const [panel, setPanel] = useState<'none' | 'emoji' | 'sticker'>('none')
  const [cat, setCat] = useState(0)
  const [recording, setRecording] = useState(false)
  const recorder = useRef<MediaRecorder | null>(null)
  const chunks = useRef<Blob[]>([])
  // 卸载时释放仍占用的麦克风轨道，避免切会话后录音状态残留。
  useEffect(() => () => {
    recorder.current?.stream.getTracks().forEach((track) => { track.stop() })
  }, [])
  const togglePanel = useCallback((next: 'emoji' | 'sticker') => {
    setPanel(open => (open === next ? 'none' : next))
  }, [])
  const pickEmoji = useCallback((emoji: string) => {
    props.onDraft(props.draft + emoji)
  }, [props.onDraft, props.draft])
  const pickFile = useCallback((event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (file !== undefined) props.onFile(file)
  }, [props.onFile])
  // 截图：经屏幕捕获取一帧转 PNG 后按附件发送，浏览器或环境不支持时报错。
  const capture = useCallback(async () => {
    try {
      const media = navigator.mediaDevices
      if (typeof media.getDisplayMedia !== 'function') throw new Error('unsupported')
      const stream = await media.getDisplayMedia({ video: true })
      const video = document.createElement('video')
      video.muted = true
      video.srcObject = stream
      await video.play()
      await new Promise((resolve) => { requestAnimationFrame(resolve) })
      const canvas = document.createElement('canvas')
      canvas.width = video.videoWidth
      canvas.height = video.videoHeight
      const ctx = canvas.getContext('2d')
      if (ctx === null || canvas.width === 0 || canvas.height === 0) throw new Error('empty-frame')
      ctx.drawImage(video, 0, 0)
      stream.getTracks().forEach((track) => { track.stop() })
      const blob = await new Promise<Blob | null>((resolve) => { canvas.toBlob(resolve, 'image/png') })
      if (blob === null) throw new Error('encode')
      setPanel('none')
      props.onFile(new File([blob], `截图 ${fileStamp()}.png`, { type: 'image/png' }))
    } catch {
      props.onError('截图未完成，请检查屏幕录制权限后重试')
    }
  }, [props.onFile, props.onError])
  // 语音：首次点击开始录制，再次点击停止并把录音按附件发送。
  const toggleVoice = useCallback(async () => {
    if (recording) {
      recorder.current?.stop()
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const mr = new MediaRecorder(stream)
      chunks.current = []
      mr.ondataavailable = (event) => {
        if (event.data.size > 0) chunks.current.push(event.data)
      }
      mr.onstop = () => {
        stream.getTracks().forEach((track) => { track.stop() })
        recorder.current = null
        setRecording(false)
        const blob = new Blob(chunks.current, { type: mr.mimeType || 'audio/webm' })
        if (blob.size === 0) {
          props.onError('录音太短，未生成语音消息')
          return
        }
        props.onFile(new File([blob], `语音消息 ${fileStamp()}.webm`, { type: blob.type }))
      }
      mr.start()
      recorder.current = mr
      setRecording(true)
    } catch {
      props.onError('无法访问麦克风，请检查系统权限后重试')
    }
  }, [recording, props.onFile, props.onError])
  return <>
    <button type="button" className={panel === 'emoji' ? css.toolOn : css.composerTool} title="表情"
      aria-label="表情" aria-pressed={panel === 'emoji'} onClick={() => { togglePanel('emoji') }}>
      <SmileyIcon />
    </button>
    <button type="button" className={panel === 'sticker' ? css.toolOn : css.composerTool} title="表情包"
      aria-label="表情包" aria-pressed={panel === 'sticker'} onClick={() => { togglePanel('sticker') }}>
      <IconCubeOutlineRegular size={17} />
    </button>
    <label className={css.composerTool} title="发送文件" aria-label="发送文件">
      <IconFolderOpenOutlineRegular size={17} />
      <input type="file" className={css.fileInput} aria-hidden disabled={props.uploading} onChange={pickFile} />
    </label>
    <button type="button" className={css.composerTool} title="截图" aria-label="截图"
      disabled={props.uploading} onClick={() => { void capture() }}>
      <IconScreenshotOutlineRegular size={17} />
    </button>
    <button type="button" className={recording ? css.toolRec : css.composerTool} title={recording ? '结束并发送' : '语音输入'}
      aria-label="语音输入" aria-pressed={recording} onClick={() => { void toggleVoice() }}>
      <IconMicrophoneOutlineRegular size={17} />
    </button>
    {recording && <span className={css.recHint} role="status">● 录音中，点击麦克风结束并发送</span>}
    {panel !== 'none' && <div className={css.menuBackdrop} onClick={() => { setPanel('none') }} />}
    {panel === 'emoji' && <div className={css.emojiPanel} role="dialog" aria-label="表情选择">
      <div className={css.emojiGrid}>
        {(emojiCategories[cat] ?? emojiCategories[0])?.items.map(emoji => <button type="button"
          key={emoji} className={css.emojiCell} title={emoji} onClick={() => { pickEmoji(emoji) }}>{emoji}</button>)}
      </div>
      <div className={css.emojiCats} role="tablist" aria-label="表情分类">
        {emojiCategories.map((category, at) => <button type="button" key={category.label} role="tab"
          aria-selected={at === cat} className={at === cat ? css.emojiCatOn : css.emojiCat}
          onClick={() => { setCat(at) }}>{category.label}</button>)}
      </div>
    </div>}
    {panel === 'sticker' && <div className={css.stickerPanel} role="dialog" aria-label="表情包">
      <div className={css.stickerGrid}>
        {stickers.map(sticker => <button type="button" key={sticker} className={css.sticker}
          title="点击发送" onClick={() => { props.onSendText(sticker); setPanel('none') }}>{sticker}</button>)}
      </div>
    </div>}
  </>
}

/** 笑脸图标：图元库缺少表情图标，这里内联绘制与工具条描边风格一致。 */
function SmileyIcon() {
  return <svg width={17} height={17} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <circle cx={12} cy={12} r={9} />
    <path d="M8.3 14.3c1 1.4 2.3 2.2 3.7 2.2s2.7-.8 3.7-2.2" />
    <circle cx={9} cy={9.8} r={0.8} fill="currentColor" stroke="none" />
    <circle cx={15} cy={9.8} r={0.8} fill="currentColor" stroke="none" />
  </svg>
}
