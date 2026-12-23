/** 在原生和嵌入式对话共用的输入区接入日报，不负责会话创建或权限校验。 */
import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import { useEffect, useState } from 'react'
import type { SessionRemote } from '@deepseek-ai/dsh-api-session-controller/client'
import type { ComposerBlocks } from '@deepseek-ai/dsh-client-ui-conversation/client'
import { ConversationBatchImport } from '../batch-import/index.ts'
import { ConversationPersonalPages } from '../personal-pages/index.ts'
import { ConversationProjectDocument } from '../project-document/index.ts'
import { BusinessFormsContainer } from './BusinessFormsContainer.tsx'
import { hasEnterpriseLogin } from './source.ts'
import { ensureSessionBound } from './session-binding.ts'
import { ConversationEquipment } from './ConversationEquipment.tsx'
import { ConversationProjectReports } from './ConversationProjectReports.tsx'
import { ConversationRecordChange } from './ConversationRecordChange.tsx'
import { hasHangyuConversation } from './conversation-scope.ts'

/** 为企业主会话启用表单；航宇运营问答不启动企业表单轮询及输入阻塞。 */
export function ConversationBusinessForms({ sessionId, useSession, useSessions, t, blocks, onNewChat, fileActions, remote }:
  PropsRuntime<'conversation.input.overlay'> & PropsLocale<'yuanshu.workbench'> & {
    fileActions?: unknown
    remote: SessionRemote
    blocks?: ComposerBlocks | undefined
    onNewChat: (signal: AbortSignal) => Promise<void>
  }) {
  const active = useSession(session => session.openState === 'open' && session.subagent === null && !session.removed)
  const hangyu = useSessions(state => hasHangyuConversation(state.byId[sessionId]?.retainedBy))
  const [reportRequested, setReportRequested] = useState(false)
  // 打开会话时按当前账号绑定长期租约；失效由业务请求 403 时统一按需重绑，可见或聚焦时补一次绑定。
  useEffect(() => {
    if (!active || hangyu || !hasEnterpriseLogin()) return
    const controller = new AbortController()
    let inFlight = false
    const renew = () => {
      if (inFlight || controller.signal.aborted) return
      inFlight = true
      const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(8000)])
      void ensureSessionBound(sessionId, signal).catch(() => {
        /* 身份或网络不可用时由需要权限的业务组件提示，不阻塞普通对话。 */
      }).finally(() => { inFlight = false })
    }
    renew()
    const onVisible = () => { if (document.visibilityState === 'visible') renew() }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', renew)
    return () => {
      controller.abort()
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', renew)
    }
  }, [active, hangyu, sessionId])
  useEffect(() => {
    if (!active || hangyu || !hasEnterpriseLogin()) return
    const controller = new AbortController()
    // 仅监听已有会话事件，普通对话不绑定日报身份或查询日报接口。
    void (async () => {
      for await (const frame of remote.observeEvent({ address: { kind: 'session', sessionId } }, controller.signal)) {
        if (frame.type !== 'event') continue
        const data = frame.event.data
        // 人工明确提到报告时提前绑定，避免首次可用性工具先于身份租约返回。
        if (frame.event.type === 'user/message' && data && typeof data === 'object' && !Array.isArray(data)
          && Array.isArray(data.content) && data.content.some(item => item && typeof item === 'object'
            && !Array.isArray(item) && item.type === 'text' && typeof item.text === 'string'
            && /日报|周报|daily.report|weekly.report/iu.test(item.text))) {
          if (!controller.signal.aborted) setReportRequested(true)
        }
        if (frame.event.type !== 'tool/call') continue
        if (data && typeof data === 'object' && !Array.isArray(data)
          && typeof data.name === 'string' && data.name.startsWith('work_records_')
          && (data.name.includes('daily_report') || data.name.includes('weekly_report'))) {
          if (!controller.signal.aborted) setReportRequested(true)
        }
      }
    })().catch(() => { /* 事件流不可用时不在普通对话展示日报故障。 */ })
    return () => { controller.abort() }
  }, [active, hangyu, remote, sessionId])
  if (!active || hangyu || !hasEnterpriseLogin()) return null
  return <>
    {reportRequested && <BusinessFormsContainer key={sessionId} session={sessionId}
      active={active} t={t} blocks={blocks} onNewChat={onNewChat} />}
    <ConversationBatchImport key={sessionId} session={sessionId} t={t} />
    <ConversationProjectDocument key={sessionId} session={sessionId} t={t} fileActions={fileActions} />
    <ConversationPersonalPages key={sessionId} session={sessionId} t={t} />
    <ConversationEquipment key={sessionId} session={sessionId} t={t} />
    <ConversationRecordChange key={sessionId} session={sessionId} t={t} />
    <ConversationProjectReports key={sessionId} session={sessionId} t={t} />
  </>
}
