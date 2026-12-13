/** 将项目模板放入指定原生对话草稿；只调用输入服务，不自动发送、不操作源文件。 */
import type { Context } from '@deepseek-ai/cordis'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { ConversationController, IConversation } from '@deepseek-ai/dsh-client-ui-conversation/client'

type TemplateConversation = IConversation & Pick<ConversationController, 'createDrafts' | 'releaseDraftAttachments'>

/** 从 Cordis 服务核对附件能力，避免跨插件导入实现类或依赖 DOM 输入框。 */
function supportsTemplateFiles(service: IConversation | undefined): service is TemplateConversation {
  return service !== undefined && 'createDrafts' in service && typeof service.createDrafts === 'function'
    && 'releaseDraftAttachments' in service && typeof service.releaseDraftAttachments === 'function'
}

/** 原生输入服务的最小事务边界，便于独立验证失败回滚与不自动发送。 */
export interface TemplateDraftTarget {
  readonly canEdit: () => boolean
  readonly addFile: (file: File) => () => void
  readonly appendPrompt: (prompt: string) => boolean
  readonly focus: () => void
}

/** 加入附件后再追加提示语，失败仅回滚本次附件，保留员工原草稿。 */
export function prepareProjectTemplateDraft(target: TemplateDraftTarget, file: File, prompt: string): void {
  if (!target.canEdit()) throw new Error('当前输入框正在发送或执行操作，请等待完成后再加入模板。')
  const rollback = target.addFile(file)
  try {
    if (!target.appendPrompt(prompt)) throw new Error('当前输入框暂不可编辑，请稍后重试。')
  } catch (error) {
    rollback()
    throw error
  }
  target.focus()
}

/** 使用准确的会话身份暂存附件和提示语，不依赖可见输入框或合成拖拽。 */
export function stageProjectTemplate(ctx: Context, sessionId: SessionId, file: File, prompt: string): void {
  const scope = ctx.sessions.scope(sessionId)
  const binding = ctx.sessions.binding(sessionId)
  const conversation = ctx.get('conversation')
  if (scope === undefined || binding === undefined || !supportsTemplateFiles(conversation)) {
    throw new Error('对话输入服务尚未就绪，请稍后重试。')
  }
  const input = conversation.input.for(scope)
  prepareProjectTemplateDraft({
    canEdit: () => input.canInsertReferences() && input.state.getSnapshot().phase === 'plain',
    addFile: (source) => {
      const attachments = conversation.createDrafts(sessionId, [source], true)
      if (!input.addAttachments(attachments.map(item => item.id))) {
        conversation.releaseDraftAttachments(attachments)
        throw new Error('附件未能加入当前输入框，请稍后重试。')
      }
      return () => {
        for (const attachment of attachments) input.removeAttachment(attachment.id)
        conversation.releaseDraftAttachments(attachments)
      }
    },
    // 原生追加接口保留员工已有的文字、附件和引用标记，不替换整个草稿。
    appendPrompt: text => conversation.input.requestDraftInitialization(binding, { prompt: text, whenDraftExists: 'append' }) === 'applied',
    focus: () => { input.focus() },
  }, file, prompt)
}
