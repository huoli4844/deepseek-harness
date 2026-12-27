/** 项目经理专题的只读数据契约；不依赖界面、网络或平台凭据。 */
import type { ProjectRecord } from './project-detail-model.ts'

/** 项目管理工作台可直达的专题页；风险、变更、交付、验收、里程碑与门禁各占独立页签。 */
export type ManagementTab = 'overview' | 'tasks' | 'governance' | 'delivery'
  | 'risks' | 'changes' | 'deliveries' | 'acceptances' | 'milestones' | 'gates'
/** 已由当前 Swagger 发布的项目资源。 */
export type ManagementResource = 'overview' | 'tasks' | 'risks' | 'changes' | 'deliveries' | 'acceptances' | 'milestones' | 'gates'
/** 字典保留后台原值，仅用于中文显示。 */
export type ProjectDictionaries = Readonly<Record<string, Readonly<Record<string, string>>>>
/** 资源读取结果，空列表与读取失败严格分开。 */
export interface ManagementResult {
  readonly data?: ProjectRecord | undefined
  readonly finance?: ProjectRecord | undefined
  readonly dictionaries: ProjectDictionaries
  readonly error?: string | undefined
  readonly financeError?: string | undefined
  readonly dictionaryError?: boolean
}
/** 只读表格列，枚举字段由正式字典解释；keys 用于后台同义字段名回退。 */
export interface ManagementColumn {
  readonly key: string
  readonly label: string
  readonly keys?: readonly string[]
  readonly dictionary?: string
  readonly width?: number
}
/** 不带框架类型的展示记录。 */
export interface ManagementRow {
  readonly key: string
  readonly cells: Readonly<Record<string, string | number | undefined>>
  /** 后台原始记录；写操作入口据此核对记录标识与必填字段。 */
  readonly record?: ProjectRecord | undefined
}
