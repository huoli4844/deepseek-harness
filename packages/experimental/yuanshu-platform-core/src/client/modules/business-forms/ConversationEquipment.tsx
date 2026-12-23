/** 挂载会话内预填业务登记弹窗；轮询独立于日报数据的读写状态。 */
/* oxlint-disable react-perf/jsx-no-new-function-as-prop -- 对话浮层的关闭回调和业务轮询共用当前会话闭包。 */
import { useRef, useState } from 'react'
import type { WorkbenchT } from '../../app/page-api.ts'
import { DynamicRecordDialog } from './DynamicRecordDialog.tsx'
import { useConversationPoll } from './conversation-poll.ts'
import { createCredentialGuard, dismissEquipment, pendingEquipment } from './source.ts'

export function ConversationEquipment({ session, t }: { readonly session: string; readonly t: WorkbenchT }) {
  const [draft, setDraft] = useState<Awaited<ReturnType<typeof pendingEquipment>>>()
  const [sameAccount] = useState(createCredentialGuard)
  const dismissed = useRef<string>(undefined)
  useConversationPoll(async (signal) => {
    if (!sameAccount()) { setDraft(undefined); return false }
    const item = await pendingEquipment(session, AbortSignal.any([signal, AbortSignal.timeout(5000)]))
    if (signal.aborted) return false
    if (item && item.id !== dismissed.current && sameAccount()) setDraft(item)
    return true
  }, session, { taskId: 'equipment', intervalMs: 2000, hiddenIntervalMs: 30_000, initialDelayMs: 1500 })
  if (!draft) return null
  const close = () => {
    dismissed.current = draft.id
    setDraft(undefined)
    void dismissEquipment(session, draft.id, AbortSignal.timeout(5000)).catch(() => undefined)
  }
  return <DynamicRecordDialog key={draft.id} draft={draft} session={session} t={t} onClose={close} />
}
