/** 每个航宇业务面板独立加载自己的监控页面，不共享 iframe 或页面状态。 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { SnapshotSelectorHook } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { BusinessPageContent } from './business-page-model.ts'
import css from './business-page.module.css'
import { observeFrameTheme } from './frame-theme.ts'

/**
 * 在工作台主区展示独立的业务监控页面实例。
 * @param props - 侧栏名称和业务域。
 * @returns 仅加载随包同源监控资源的业务页面。
 */
export function BusinessPage({ label, content, useDestination, onDestinationConsumed }: {
  readonly label: string
  readonly content: BusinessPageContent
  readonly useDestination?: SnapshotSelectorHook<string | undefined>
  readonly onDestinationConsumed?: () => void
}) {
  const frameRef = useRef<HTMLIFrameElement>(null)
  const domain = content.domain
  const destination = useDestination?.(value => value)
  const consumed = useRef(onDestinationConsumed)
  consumed.current = onDestinationConsumed
  const [loaded, setLoaded] = useState(false)
  useEffect(() => {
    if (!loaded || destination === undefined) return
    const target = destination.split(':')[0]
    if (target !== 'overview' && target !== 'risk') return
    frameRef.current?.contentWindow?.postMessage({ type: 'yuanshu-operations-page', target }, window.location.origin)
    consumed.current?.()
  }, [loaded, destination])
  useLayoutEffect(() => {
    const frame = frameRef.current
    if (!frame) return
    if (content.assistant) {
      window.parent.postMessage({ type: 'yuanshu-hangyu-assistant-embed', action: 'mode', enabled: true }, window.location.origin)
    }
    const stopTheme = observeFrameTheme(frame)
    return () => {
      frame.contentWindow?.postMessage({ type: 'yuanshu-hangyu-assistant-embed', action: 'close' }, window.location.origin)
      if (content.assistant) {
        window.parent.postMessage({ type: 'yuanshu-hangyu-assistant-embed', action: 'mode', enabled: false }, window.location.origin)
      }
      stopTheme()
    }
  }, [content.assistant])
  return (
    <>
      <iframe
        ref={frameRef}
        className={css.frame}
        src={`/yuanshu-hangyu/brain/index.html?business=${domain}`}
        title={domain === 'safety' ? `${label} · 运行监控` : `${label} · 运营监控仿真`}
        data-hangyu-business-page={content.assistant ? domain : undefined}
        onLoad={() => { setLoaded(true) }}
        sandbox="allow-scripts allow-same-origin"
      />
    </>
  )
}
