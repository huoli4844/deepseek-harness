/** 图片灯箱：点击背景或按 Esc 关闭，右键提供复制图片、另存为与关闭。 */
import { useCallback, useEffect, useState } from 'react'
import type { MouseEvent } from 'react'
import css from './chat.module.css'

interface Props {
  readonly title: string
  readonly url: string
  readonly onDownload: () => void
  readonly onClose: () => void
}

/**
 * 渲染全屏图片灯箱；打开期间按 Esc 退出，右键自定义菜单替代浏览器默认菜单。
 * @param props - 标题、对象地址与下载/关闭回调。
 * @returns 灯箱节点。
 */
export function Lightbox(props: Props) {
  const { onClose } = props
  const [menu, setMenu] = useState<{ x: number; y: number }>()
  const [failed, setFailed] = useState(false)
  // 打开期间监听 Esc 退出（灯箱是模态层，直接挂 window 避免焦点不在节点上时失效）。
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => { window.removeEventListener('keydown', onKey) }
  }, [onClose])
  const closeMenu = useCallback(() => { setMenu(undefined) }, [])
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
  return <div className={css.lightbox} role="dialog" aria-label="图片预览"
    onClick={onClose} onContextMenu={openMenu}>
    <div className={css.lightboxBar} onClick={(e) => { e.stopPropagation() }}>
      <span className={css.lightboxName}>{props.title}</span>
      <button type="button" className={css.linkBtn} onClick={() => { props.onDownload() }}>下载</button>
      <button type="button" className={css.linkBtn} onClick={onClose}>关闭</button>
    </div>
    <img className={css.lightboxImg} src={props.url} alt={props.title}
      onClick={(e) => { e.stopPropagation() }} />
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
