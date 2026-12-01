/** 在原生和嵌入式对话共用的输入区接入日报，不负责会话创建或权限校验。 */
import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { ComposerBlocks } from '@deepseek-ai/dsh-client-ui-conversation/client'
import { ConversationBatchImport } from '../batch-import/index.ts'
import { ConversationPersonalPages } from '../personal-pages/index.ts'
import { ConversationProjectDocument } from '../project-document/index.ts'
import { BusinessFormsContainer } from './BusinessFormsContainer.tsx'
import { hasEnterpriseLogin } from './source.ts'
import { ConversationEquipment } from './ConversationEquipment.tsx'
import { ConversationProjectReports } from './ConversationProjectReports.tsx'
import { ConversationRecordChange } from './ConversationRecordChange.tsx'

/** 仅为已打开的、登录企业账号的主会话启用日报租约与弹窗。 */
export function ConversationBusinessForms({ sessionId, useSession, t, blocks, onNewChat, fileActions }:
  PropsRuntime<'conversation.input.overlay'> & PropsLocale<'yuanshu.workbench'> & {
    fileActions?: unknown
    blocks?: ComposerBlocks | undefined
    onNewChat: (signal: AbortSignal) => Promise<void>
  }) {
  const active = useSession(session => session.openState === 'open' && session.subagent === null && !session.removed)
  if (!active || !hasEnterpriseLogin()) return null
  return <>
    <BusinessFormsContainer key={sessionId} session={sessionId} active={active} t={t} blocks={blocks} onNewChat={onNewChat} />
    <ConversationBatchImport key={sessionId} session={sessionId} t={t} />
    <ConversationProjectDocument key={sessionId} session={sessionId} t={t} fileActions={fileActions} />
    <ConversationPersonalPages key={sessionId} session={sessionId} t={t} />
    <ConversationEquipment key={sessionId} session={sessionId} t={t} />
    <ConversationRecordChange key={sessionId} session={sessionId} t={t} />
    <ConversationProjectReports key={sessionId} session={sessionId} t={t} />
  </>
}
