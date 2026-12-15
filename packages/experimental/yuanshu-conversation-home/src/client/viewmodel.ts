/** 空白会话显示规则；只读取快照，不依赖 React、网络或输入副作用。 */
interface SuggestionVisibility {
  readonly session: {
    readonly blank: boolean
    readonly promptAttempted: boolean
    readonly running: boolean
    readonly removed: boolean
    readonly subagent: unknown
  }
  readonly input: { readonly draft: string; readonly attachmentIds: readonly unknown[] }
}

/** 判断当前会话是否适合显示建议，不覆盖已经编辑的草稿或附件。 */
export function showSuggestions({ session, input }: SuggestionVisibility): boolean {
  return session.blank && !session.promptAttempted && !session.running && !session.removed
    && session.subagent === null && input.draft.trim() === '' && input.attachmentIds.length === 0
}
