/** 元枢市场后台条目管理模型：定义技能详情、编辑草稿与写入字段，不依赖网络或界面。 */

/** 支持后台编辑与删除的市场条目类型。 */
export type BackendCatalogKind = 'skill' | 'agent'

/** 后台条目管理操作。 */
export type CatalogAdminMode = 'edit' | 'delete'

/** 当前打开的管理弹窗目标，只携带渲染与提交所需的最小信息。 */
export interface CatalogAdminTarget {
  /** 条目类型。 */
  readonly kind: BackendCatalogKind
  /** 编辑或删除。 */
  readonly mode: CatalogAdminMode
  /** 后台技能标识或智能体编码。 */
  readonly id: string
  /** 卡片显示名称。 */
  readonly name: string
  /** 卡片说明。 */
  readonly description: string
  /** 卡片能力标签。 */
  readonly tags: readonly string[]
}

/** 后台技能详情中可编辑字段的归一化值。 */
export interface SkillDetail {
  readonly id: string
  readonly name: string
  readonly displayName: string
  readonly description: string
  readonly category: string
  readonly version: string
  readonly tags: string
  readonly content: string
  readonly author: string
  readonly raw: Record<string, unknown>
}

/** 技能编辑表单草稿，标签以逗号分隔文本呈现。 */
export interface SkillEditDraft {
  readonly displayName: string
  readonly description: string
  readonly category: string
  readonly version: string
  readonly tags: string
  readonly content: string
  readonly author: string
}

/** 技能更新请求中允许提交的字段，只包含被用户修改的项。 */
export interface SkillUpdatePayload {
  readonly display_name?: string
  readonly description?: string
  readonly category?: string
  readonly version?: string
  readonly tags?: string
  readonly content?: string
  readonly author?: string
}

/** 智能体编辑表单草稿，标签以逗号分隔文本呈现。 */
export interface AgentEditDraft {
  readonly name: string
  readonly description: string
  readonly tags: string
}

/** 智能体保存请求字段，对应后台保存智能体接口。 */
export interface AgentUpdatePayload {
  readonly code: string
  readonly name: string
  readonly description: string
  readonly tags: readonly string[]
}

/** 后台字典选项，界面显示 label 并提交 value。 */
export interface DictOption {
  readonly value: string
  readonly label: string
}
