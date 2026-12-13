/** 项目详情读取契约；只描述后台响应，不依赖 React 或展示文案。 */

/** 可按项目编码读取的详情资源。 */
export type ProjectDetailResource = 'budgets' | 'finance-summary' | 'purchase-orders' | 'milestones' | 'gates' | 'stakeholders' | 'documents' | 'reports'

/** 后台列表项的字段契约尚未细化，保留原始字段供视图模型严格提取。 */
export type ProjectRecord = Readonly<Record<string, unknown>>

/** 单项资源读取结果。 */
export interface ProjectResourceData {
  readonly data?: ProjectRecord
  readonly failed: boolean
  readonly status?: number
}

/** 按项目编码隔离的全部只读资源。 */
export type ProjectDetailData = Readonly<Record<ProjectDetailResource, ProjectResourceData>>
