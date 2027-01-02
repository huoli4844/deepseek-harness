/** 媒体查看器：图片支持缩放、旋转与拖拽平移，视频内嵌播放；左右切换当前会话的图片与视频，点击背景或按 Esc 关闭。 */
import { useCallback, useEffect, useRef, useState } from 'react'
import type { MouseEvent, PointerEvent } from 'react'
import { IMAGE_VIEW_FIT, IMAGE_ZOOM_STEP, rotateImageView, zoomImageAt } from './viewmodel.ts'
import type { ImageView, MediaItem, MediaKind } from './viewmodel.ts'
import css from './chat.module.css'

interface Props {
  readonly title: string
  readonly url: string
  readonly kind?: MediaKind | undefined
  /** 可切换的媒体序列（图片与视频）；缺省或少于 2 项时不显示切换按钮。 */
  readonly items?: readonly MediaItem[] | undefined
  /** 当前项在序列中的下标。 */
  readonly index?: number | undefined
  /** 切换到序列中指定下标的媒体。 */
  readonly onSwitch?: ((next: number, item: MediaItem) => void) | undefined
  readonly onDownload: () => void
  readonly onClose: () => void
}

interface DragState {
  readonly pointerId: number
  readonly startX: number
  readonly startY: number
  readonly originX: number
  readonly originY: number
  moved: boolean
}

/**
 * 渲染全屏媒体查看器；图片支持缩放、旋转与拖拽，视频支持内嵌播放，左右按钮与 ←/→ 键切换同会话媒体。
 * @param props - 当前媒体、媒体序列、地址解析与下载/关闭回调。
 * @returns 查看器节点。
 */
export function Lightbox(props: Props) {
  const { onClose } = props
  const [view, setView] = useState<ImageView>(IMAGE_VIEW_FIT)
  const [menu, setMenu] = useState<{ x: number; y: number }>()
  const [failed, setFailed] = useState(false)
  const [dragging, setDragging] = useState(false)
  const stageRef = useRef<HTMLDivElement>(null)
  const imgRef = useRef<HTMLImageElement>(null)
  const dragRef = useRef<DragState | undefined>(undefined)
  const suppressClick = useRef(false)
  const items = props.items ?? []
  const index = props.index ?? 0
  const current = items[index]
  const kind = current?.kind ?? props.kind ?? 'image'
  const title = current?.line.file_name ?? props.title
  const count = items.length
  const canSwitch = count > 1
  // 只有放大或旋转后才允许拖拽，否则轻点背景应保持关闭灯箱的语义。
  const pannable = kind === 'image' && (view.scale !== 1 || view.rotation % 180 !== 0)
  // 切换媒体后重置缩放/旋转状态与失败标记，避免上一张的视图带到下一张。
  useEffect(() => {
    setView(IMAGE_VIEW_FIT)
    setMenu(undefined)
    setFailed(false)
  }, [index, current?.line.message_id])
  const zoomBy = useCallback((factor: number) => {
    setView(currentView => zoomImageAt(currentView, currentView.scale * factor, 0, 0))
  }, [])
  const zoomIn = useCallback(() => { zoomBy(IMAGE_ZOOM_STEP) }, [zoomBy])
  const zoomOut = useCallback(() => { zoomBy(1 / IMAGE_ZOOM_STEP) }, [zoomBy])
  const fit = useCallback(() => {
    setView(currentView => ({ ...IMAGE_VIEW_FIT, rotation: currentView.rotation }))
  }, [])
  const rotate = useCallback(() => {
    setView(currentView => rotateImageView(currentView, 1))
  }, [])
  const actualSize = useCallback(() => {
    const img = imgRef.current
    if (img === null || img.naturalWidth === 0 || img.clientWidth === 0) return
    setView(currentView => zoomImageAt({ ...currentView, x: 0, y: 0 }, img.naturalWidth / img.clientWidth, 0, 0))
  }, [])
  // 通知父级切换索引：查看器保持无状态索引，由上层传入新 index 与 url。
  const step = useCallback((delta: number) => {
    if (!canSwitch || props.items === undefined) return
    const next = (index + delta + count) % count
    const target = items[next]
    if (target === undefined) return
    props.onSwitch?.(next, target)
  }, [canSwitch, count, index, items, props])
  // 打开期间监听 Esc 退出、缩放快捷键与左右切换（灯箱是模态层，直接挂 window 避免焦点不在节点上时失效）。
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { onClose(); return }
      if (event.metaKey || event.ctrlKey || event.altKey) return
      if (event.key === '+' || event.key === '=') { event.preventDefault(); zoomBy(IMAGE_ZOOM_STEP) }
      else if (event.key === '-' || event.key === '_') { event.preventDefault(); zoomBy(1 / IMAGE_ZOOM_STEP) }
      else if (event.key === '0') { event.preventDefault(); fit() }
      else if (event.key === 'r' || event.key === 'R') { event.preventDefault(); rotate() }
      else if (event.key === 'ArrowLeft') { event.preventDefault(); step(-1) }
      else if (event.key === 'ArrowRight') { event.preventDefault(); step(1) }
    }
    window.addEventListener('keydown', onKey)
    return () => { window.removeEventListener('keydown', onKey) }
  }, [onClose, zoomBy, fit, rotate, step])
  // 滚轮以指针位置为锚缩放；React 的 wheel 监听是被动的，只能手动挂非被动监听才能阻止默认滚动。
  useEffect(() => {
    const stage = stageRef.current
    if (stage === null || kind !== 'image') return
    const onWheel = (event: globalThis.WheelEvent) => {
      event.preventDefault()
      const rect = stage.getBoundingClientRect()
      const px = event.clientX - (rect.left + rect.width / 2)
      const py = event.clientY - (rect.top + rect.height / 2)
      const factor = event.deltaY < 0 ? 1.1 : 1 / 1.1
      setView(currentView => zoomImageAt(currentView, currentView.scale * factor, px, py))
    }
    stage.addEventListener('wheel', onWheel, { passive: false })
    return () => { stage.removeEventListener('wheel', onWheel) }
  }, [kind])
  const closeMenu = useCallback(() => { setMenu(undefined) }, [])
  const stopClick = useCallback((event: MouseEvent<HTMLElement>) => { event.stopPropagation() }, [])
  const openMenu = useCallback((event: MouseEvent<HTMLDivElement>) => {
    event.preventDefault()
    event.stopPropagation()
    setFailed(false)
    setMenu({ x: event.clientX, y: event.clientY })
  }, [])
  const copy = useCallback(() => {
    setMenu(undefined)
    void copyImage(props.url).then(() => { onClose() }, () => { setFailed(true) })
  }, [props.url, onClose])
  const save = useCallback(() => {
    setMenu(undefined)
    props.onDownload()
  }, [props.onDownload])
  const onPointerDown = useCallback((event: PointerEvent<HTMLDivElement>) => {
    suppressClick.current = false
    if (event.button !== 0) return
    if (view.scale === 1 && view.rotation % 180 === 0) return
    event.currentTarget.setPointerCapture(event.pointerId)
    dragRef.current = {
      pointerId: event.pointerId, startX: event.clientX, startY: event.clientY,
      originX: view.x, originY: view.y, moved: false,
    }
    setDragging(true)
  }, [view])
  const onPointerMove = useCallback((event: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current
    if (drag === undefined || drag.pointerId !== event.pointerId) return
    const dx = event.clientX - drag.startX
    const dy = event.clientY - drag.startY
    if (!drag.moved && Math.abs(dx) + Math.abs(dy) > 3) {
      drag.moved = true
      suppressClick.current = true
    }
    if (!drag.moved) return
    setView(currentView => ({ ...currentView, x: drag.originX + dx, y: drag.originY + dy }))
  }, [])
  const endDrag = useCallback((event: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current
    if (drag === undefined || drag.pointerId !== event.pointerId) return
    dragRef.current = undefined
    setDragging(false)
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
  }, [])
  const onDoubleClick = useCallback((event: MouseEvent<HTMLDivElement>) => {
    if (kind !== 'image') return
    const stage = stageRef.current
    if (stage === null) return
    const rect = stage.getBoundingClientRect()
    const px = event.clientX - (rect.left + rect.width / 2)
    const py = event.clientY - (rect.top + rect.height / 2)
    setView(currentView => currentView.scale === 1 && currentView.x === 0 && currentView.y === 0
      ? zoomImageAt(currentView, 2, px, py)
      : { ...IMAGE_VIEW_FIT, rotation: currentView.rotation })
  }, [kind])
  const onBackdropClick = useCallback(() => {
    // 拖拽平移结束时浏览器仍会派发 click，必须吞掉这一次以免误关灯箱。
    if (suppressClick.current) { suppressClick.current = false; return }
    onClose()
  }, [onClose])
  const onImageClick = useCallback((event: MouseEvent<HTMLImageElement>) => { event.stopPropagation() }, [])
  const onVideoClick = useCallback((event: MouseEvent<HTMLVideoElement>) => { event.stopPropagation() }, [])
  return <div className={css.lightbox} role="dialog" aria-label={kind === 'video' ? '视频预览' : '图片预览'}
    onClick={onBackdropClick} onContextMenu={kind === 'image' ? openMenu : undefined}>
    <div className={css.lightboxBar} onClick={stopClick}>
      <span className={css.lightboxName}>{title}</span>
      {canSwitch && <span className={css.lightboxCount}>{index + 1}/{count}</span>}
      <button type="button" className={css.linkBtn} onClick={() => { props.onDownload() }}>下载</button>
      <button type="button" className={css.linkBtn} onClick={onClose}>关闭</button>
    </div>
    <div ref={stageRef} className={css.lightboxStage} style={{ cursor: pannable ? (dragging ? 'grabbing' : 'grab') : 'default' }}
      onPointerDown={onPointerDown} onPointerMove={onPointerMove}
      onPointerUp={endDrag} onPointerCancel={endDrag} onDoubleClick={onDoubleClick}>
      {canSwitch && <button type="button" className={css.lightboxNav} data-side="prev"
        aria-label="上一张" title="上一张（←）" onClick={(event) => { event.stopPropagation(); step(-1) }}>‹</button>}
      {kind === 'video'
        ? <video key={props.url} className={css.lightboxVideo} src={props.url} controls playsInline
          autoPlay onClick={onVideoClick} />
        : <img ref={imgRef} className={css.lightboxImg} src={props.url} alt={title} draggable={false}
          style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale}) rotate(${view.rotation}deg)` }}
          onClick={onImageClick} />}
      {canSwitch && <button type="button" className={css.lightboxNav} data-side="next"
        aria-label="下一张" title="下一张（→）" onClick={(event) => { event.stopPropagation(); step(1) }}>›</button>}
    </div>
    <div className={css.lightboxControls} onClick={stopClick}>
      {kind === 'image' && <>
        <button type="button" className={css.lightboxTool} aria-label="缩小" title="缩小（-）" onClick={zoomOut}>
          <ZoomIcon minus />
        </button>
        <button type="button" className={css.lightboxPct} aria-label="恢复适应窗口" title="恢复适应窗口（0）" onClick={fit}>
          {Math.round(view.scale * 100)}%
        </button>
        <button type="button" className={css.lightboxTool} aria-label="放大" title="放大（+）" onClick={zoomIn}>
          <ZoomIcon />
        </button>
        <span className={css.lightboxSep} aria-hidden />
        <button type="button" className={css.lightboxTool} aria-label="顺时针旋转" title="顺时针旋转（R）" onClick={rotate}>
          <RotateIcon />
        </button>
        <button type="button" className={css.lightboxTextBtn} aria-label="原始大小" title="按原始像素显示（1:1）" onClick={actualSize}>
          1:1
        </button>
      </>}
    </div>
    {failed && <p className={css.lightboxHint} role="alert">复制失败，请改用下载</p>}
    {menu !== undefined && <>
      <div className={css.lightboxMenuBackdrop} onClick={closeMenu}
        onContextMenu={(e) => { e.preventDefault(); closeMenu() }} />
      <div className={css.lightboxMenu} role="menu" aria-label="图片操作"
        style={{ left: menu.x, top: menu.y }}>
        <button type="button" role="menuitem" className={css.menuItem} onClick={copy}>复制图片</button>
        <button type="button" role="menuitem" className={css.menuItem} onClick={save}>另存为</button>
        <button type="button" role="menuitem" className={css.menuItem} onClick={onClose}>关闭</button>
      </div>
    </>}
  </div>
}

/** 放大镜图标，minus 为真时中心横线表示缩小。 */
function ZoomIcon(props: { readonly minus?: boolean }) {
  return <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth={1.7} strokeLinecap="round" aria-hidden>
    <circle cx="11" cy="11" r="7" />
    {props.minus === true ? <path d="M8 11h6" /> : <path d="M8 11h6M11 8v6" />}
    <path d="M20.5 20.5 16 16" />
  </svg>
}

/** 顺时针旋转图标。 */
function RotateIcon() {
  return <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M20 12a8 8 0 1 1-2.34-5.66" />
    <path d="M20 4v4.5h-4.5" />
  </svg>
}

/** 经 canvas 统一转成 PNG 后写入剪贴板，规避原图格式不被 ClipboardItem 接受的问题。 */
async function copyImage(url: string): Promise<void> {
  const response = await fetch(url)
  const blob = await response.blob()
  const bitmap = await createImageBitmap(blob)
  const canvas = document.createElement('canvas')
  canvas.width = bitmap.width
  canvas.height = bitmap.height
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0)
  const png = await new Promise<Blob | null>((resolve) => { canvas.toBlob(resolve, 'image/png') })
  if (png === null) throw new Error('canvas toBlob failed')
  await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })])
}
