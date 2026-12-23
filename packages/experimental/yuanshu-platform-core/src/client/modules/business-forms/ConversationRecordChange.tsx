/** 按会话轮询编辑和删除草稿，独立于新增表单。 */
/* oxlint-disable react-perf/jsx-no-new-function-as-prop -- 对话浮层的事件处理器需要捕获当前会话和草稿状态。 */
import { useRef, useState } from 'react'
import type { WorkbenchT } from '../../app/page-api.ts'
import { useConversationPoll } from './conversation-poll.ts'
import { createCredentialGuard, dismissRecordChange, pendingRecordChange } from './source.ts'
import { BatchDeleteDialog } from './BatchDeleteDialog.tsx'
import { RecordChangeDialog } from './RecordChangeDialog.tsx'

/** 只向当前登录账号展示当前会话的记录变更界面。 */
export function ConversationRecordChange({ session, t }: { readonly session: string; readonly t: WorkbenchT }) {
  const [draft, setDraft] = useState<Awaited<ReturnType<typeof pendingRecordChange>>>()
  const [sameAccount] = useState(createCredentialGuard)
  const dismissed = useRef<string>(undefined)
  useConversationPoll(async (signal) => {
    if (!sameAccount()) { setDraft(undefined); return false }
    const item = await pendingRecordChange(session, AbortSignal.any([signal, AbortSignal.timeout(5000)]))
    if (signal.aborted) return false
    if (item && item.id !== dismissed.current && sameAccount()) setDraft(item)
    return true
  }, session, { taskId: 'record-change', intervalMs: 2000, hiddenIntervalMs: 30_000, initialDelayMs: 1500 })
  if (!draft) return null
  const close = () => {
    dismissed.current = draft.id
    setDraft(undefined)
    void dismissRecordChange(session, draft.id, AbortSignal.timeout(5000)).catch(() => undefined)
  }
  if (draft.rows) return <BatchDeleteDialog key={draft.id} draft={draft} session={session} t={t} onClose={close} />
  return <RecordChangeDialog key={draft.id} draft={draft} session={session} t={t} onClose={close} />
}
