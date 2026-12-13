/** 顶部 Web 入口容器：签发票据后交给浏览器，管理等待和失败提示，不访问后台凭据。 */
import { useEffect, useRef, useState } from 'react'
import { Button, IconGlobeOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { WorkbenchModal as Modal } from '../../shared/BusinessFormModal.tsx'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import { ConsoleTicketError, loadConsoleUrl } from './source.ts'

/** 顶栏 Web 按钮沿用宿主样式；Electron 的 window-open 处理器使用系统默认浏览器。 */
export function OpenConsoleButton({ t, className, request = loadConsoleUrl }: {
  readonly t: PropsLocale<'yuanshu.workbench'>['t']
  readonly className?: string | undefined
  readonly request?: (signal: AbortSignal) => Promise<string>
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const active = useRef<AbortController | undefined>(undefined)
  const cooldown = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => { active.current?.abort(); clearTimeout(cooldown.current) }, [])

  const open = async (): Promise<void> => {
    if (active.current) return
    const controller = new AbortController()
    active.current = controller
    setBusy(true)
    setError(undefined)
    const started = Date.now()
    try {
      const url = await request(controller.signal)
      if (!controller.signal.aborted) window.open(url, '_blank', 'noopener,noreferrer')
    } catch (reason) {
      if (controller.signal.aborted) return
      const key = reason instanceof ConsoleTicketError && reason.status === 401 ? 'consoleSso.loginRequired'
        : reason instanceof ConsoleTicketError && reason.status === 409 ? 'consoleSso.accountChanged' : 'consoleSso.failed'
      setError(reason instanceof ConsoleTicketError && reason.detail ? reason.detail : t(key))
    } finally {
      if (!controller.signal.aborted) {
        cooldown.current = setTimeout(() => { active.current = undefined; setBusy(false) }, Math.max(0, 1500 - (Date.now() - started)))
      }
    }
  }

  return <>
    <button type="button" className={className} disabled={busy} aria-busy={busy}
      aria-label={t('header.openWeb')} title={t(busy ? 'consoleSso.opening' : 'header.openWeb')}
      onClick={() => { void open() }}><IconGlobeOutlineRegular size={16} /></button>
    <Modal open={error !== undefined} title={t('header.openWeb')} closeLabel={t('consoleSso.close')}
      onClose={() => { setError(undefined) }} footer={<Button onClick={() => { setError(undefined) }}>{t('consoleSso.close')}</Button>}>
      <p role="alert">{error}</p>
    </Modal>
  </>
}
