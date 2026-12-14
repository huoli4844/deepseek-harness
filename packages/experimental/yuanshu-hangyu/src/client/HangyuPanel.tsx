/** 航宇整窗容器：展示智慧脑，导航由内页管理，不读取业务数据。 */
import { useEffect, useRef, useState } from 'react'
import type { PropsRenderSlots, SnapshotSelectorHook } from '@deepseek-ai/dsh-client-ui-slots/client'
import { IconChevronLeftOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import css from './hangyu-panel.module.css'

/** 航宇页嵌入宿主主内容区，返回操作交由宿主切回原生对话区。 */
export function HangyuPanel({ onReturn, renderSlot, useDestination }: { readonly onReturn: () => void
  readonly useDestination?: SnapshotSelectorHook<string | undefined> } & PropsRenderSlots<'yuanshu.hangyu.assistant'>) {
  const destination = useDestination?.(value => value)
  const frameRef = useRef<HTMLIFrameElement>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const pointerInTop = useRef(false)
  const [maximized, setMaximized] = useState(false)
  const openBrainMenu = () => {
    pointerInTop.current = true
    frameRef.current?.contentWindow?.postMessage({ type: 'yuanshu-brain-menu', open: true }, '*')
  }
  const syncDestination = () => {
    if (destination) frameRef.current?.contentWindow?.postMessage({ type: 'yuanshu-operations-page', target: destination.split(':')[0] }, window.location.origin)
  }
  useEffect(syncDestination, [destination])
  const syncBrainMenu = () => { if (pointerInTop.current) openBrainMenu(); syncDestination() }

  /* 全屏由外壳执行：对包含问答面板与边缘感应条的整块容器全屏，
     这样内页点「全屏」后仍能移入右边缘唤出智能问答。 */
  useEffect(() => {
    const maximizedRef = { current: false }
    const frame = (): HTMLIFrameElement | null => frameRef.current

    const postState = (on: boolean): void => {
      frame()?.contentWindow?.postMessage({ type: 'yuanshu-hangyu-fullscreen-state', on }, window.location.origin)
    }

    const apply = async (on: boolean): Promise<void> => {
      const element = rootRef.current
      if (!element) return
      if (!on) {
        if (document.fullscreenElement) {
          try { await document.exitFullscreen() } catch { /* 已退出时不报错 */ }
        }
        maximizedRef.current = false
        setMaximized(false)
        postState(false)
        return
      }
      if (document.fullscreenElement) { postState(true); return }
      if (typeof element.requestFullscreen === 'function') {
        try {
          await element.requestFullscreen()
          maximizedRef.current = false
          setMaximized(false)
          postState(true)
          return
        } catch { /* 浏览器拒绝时退化为窗口内最大化 */ }
      }
      maximizedRef.current = true
      setMaximized(true)
      postState(true)
    }

    const receive = (event: MessageEvent<unknown>): void => {
      if (event.origin !== window.location.origin || event.source !== frame()?.contentWindow) return
      if (!event.data || typeof event.data !== 'object') return
      const data = event.data as Record<string, unknown>
      if (data.type === 'yuanshu-hangyu-fullscreen') void apply(data.on === true)
      if (data.type === 'yuanshu-hangyu-fullscreen-query') postState(Boolean(document.fullscreenElement) || maximizedRef.current)
    }
    const onChange = (): void => { postState(Boolean(document.fullscreenElement) || maximizedRef.current) }
    // 浏览器拒绝原生全屏、退化为窗口内最大化时，Esc 也要能收起。
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape' || !maximizedRef.current) return
      event.stopPropagation()
      maximizedRef.current = false
      setMaximized(false)
      postState(false)
    }

    window.addEventListener('message', receive)
    document.addEventListener('fullscreenchange', onChange)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('message', receive)
      document.removeEventListener('fullscreenchange', onChange)
      window.removeEventListener('keydown', onKey)
      maximizedRef.current = false
    }
  }, [])

  return <section className={css.surface} aria-label="运营监控中心">
    <link rel="stylesheet" href="/yuanshu-hangyu/brain/brain-dispatch-tokens.css" />
    <div ref={rootRef} className={`${css.root} hangyu-dispatch-theme${maximized ? ` ${css.maximized}` : ''}`}>
      <div className={css.topSensor} aria-hidden="true" onPointerEnter={openBrainMenu} onPointerMove={openBrainMenu} />
      <button type="button" className={css.returnButton} onClick={onReturn} aria-label="返回 DeepSeek Harness"
        title="返回 DeepSeek Harness">
        <IconChevronLeftOutlineRegular size={15} />
      </button>
      <iframe ref={frameRef} className={css.frame} src="/yuanshu-hangyu/brain/index.html" title="元枢智慧脑"
        onLoad={syncBrainMenu} allow="fullscreen" sandbox="allow-scripts allow-same-origin" />
      {renderSlot('yuanshu.hangyu.assistant', {})}
    </div>
  </section>
}
