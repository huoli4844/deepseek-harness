/** 按会话轮询编辑和删除草稿，独立于新增表单。 */
import { useEffect, useRef, useState } from 'react'
import type { WorkbenchT } from '../../app/page-api.ts'
import { createCredentialGuard, dismissRecordChange, pendingRecordChange } from './source.ts'
import { BatchDeleteDialog } from './BatchDeleteDialog.tsx'
import { RecordChangeDialog } from './RecordChangeDialog.tsx'

/** 只向当前登录账号展示当前会话的记录变更界面。 */
export function ConversationRecordChange({ session, t }: { readonly session: string; readonly t: WorkbenchT }) {
  const [draft, setDraft] = useState<Awaited<ReturnType<typeof pendingRecordChange>>>()
  const dismissed = useRef<string>(undefined)
  useEffect(() => {
    const account = createCredentialGuard()
    const controller = new AbortController()
    let timer: ReturnType<typeof setTimeout> | undefined
    const poll = async () => {
      if (!account()) { setDraft(undefined); return }
      const item = await pendingRecordChange(session, AbortSignal.any([controller.signal, AbortSignal.timeout(5000)]))
        .catch(() => undefined)
      if (controller.signal.aborted) return
      if (item && item.id !== dismissed.current && account()) setDraft(item)
      timer = setTimeout(() => { void poll() }, 2000)
    }
    timer = setTimeout(() => { void poll() }, 1500)
    return () => { controller.abort(); clearTimeout(timer) }
  }, [session])
  if (!draft) return null
  const close = () => {
    dismissed.current = draft.id
    setDraft(undefined)
    void dismissRecordChange(session, draft.id, AbortSignal.timeout(5000)).catch(() => undefined)
  }
  if (draft.rows) return <BatchDeleteDialog key={draft.id} draft={draft} session={session} t={t} onClose={close} />
  return <RecordChangeDialog key={draft.id} draft={draft} session={session} t={t} onClose={close} />
}
