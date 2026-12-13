/** 输入区当前工作区入口：弹窗直接挂载原生 Harness 列表工厂，不自建列表或操作栏。 */
import { useRef, useState } from 'react'

import { WorkbenchModal as Modal } from '../shared/BusinessFormModal.tsx'
import type { PropsRenderFactories } from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from '@deepseek-ai/dsh-client-ui-workspace/client'
import type { WorkspaceId, WorkspaceSnapshot } from '@deepseek-ai/dsh-api-workspace-controller/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { WorkbenchT } from './page-api.ts'
import shellCss from './shell.module.css'
import css from './RailWorkspaceDialog.module.css'

/** 原生列表弹窗所需的当前会话及局部会话导航回调。 */
export interface RailWorkspaceTreeProps {
  readonly t: WorkbenchT
  readonly workspaces: WorkspaceSnapshot
  readonly currentSessionId?: SessionId | undefined
  readonly openSession: (id: SessionId) => Promise<void>
  readonly createSession: (id: WorkspaceId) => Promise<void>
  readonly renderFactorySlot: PropsRenderFactories['renderFactorySlot']
}

/** 显示当前工作区名称，弹窗复用原生搜索、视图及列表行操作。 */
export function RailWorkspaceTree({
  t, workspaces, currentSessionId, openSession, createSession, renderFactorySlot,
}: RailWorkspaceTreeProps) {
  const [open, setOpen] = useState(false)
  const [error, setError] = useState(false)
  const [busy, setBusy] = useState(false)
  const lock = useRef(false)
  const workspace = workspaces.items.find(row => currentSessionId !== undefined && row.sessionIds.includes(currentSessionId))
  const title = workspace?.title.trim() || (workspace ? t('rail.workspaceDefault') : t('rail.ungrouped'))
  const run = async (action: () => Promise<void>): Promise<void> => {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    setError(false)
    try { await action(); setOpen(false) }
    catch { setError(true) }
    finally { lock.current = false; setBusy(false) }
  }
  return <div className={shellCss.railWorkspace}>
    <button type="button" className={shellCss.railWorkspaceTrigger} title={workspace?.path}
      aria-haspopup="dialog" aria-expanded={open}
      onClick={(event) => { event.currentTarget.focus(); setOpen(true); setError(false) }}>{title}</button>
    <Modal open={open} title={t('rail.workspaceBar')} closeLabel={t('settings.close')}
      className={css.dialog ?? ''} onClose={() => { if (!lock.current) setOpen(false) }}>
      {error ? <p role="alert">{t('rail.workspaceActionFailed')}</p> : null}
      <div className={css.body} aria-busy={busy} inert={busy}>
        {open ? renderFactorySlot('workspace.browser', {
          wide: true, expandSidebar: () => {}, embedded: true,
          onOpen: (id) => { void run(() => openSession(id)) },
          onStart: (id) => { void run(() => createSession(id)) },
        }) : null}
      </div>
    </Modal>
  </div>
}
