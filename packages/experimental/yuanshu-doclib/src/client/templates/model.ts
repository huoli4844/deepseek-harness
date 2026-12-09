/** 项目模板浏览的领域契约；不依赖 React、网络和工作台业务实现。 */

/** 当前项目作为生成依据的可核实上下文。 */
export interface TemplateProject {
  readonly code: string
  readonly name: string
  readonly stage: string
}

/** 只将文件和提示语暂存到对话，不负责发送或生成。 */
export type StageTemplateDraft = (file: File, prompt: string, signal: AbortSignal) => Promise<void>
