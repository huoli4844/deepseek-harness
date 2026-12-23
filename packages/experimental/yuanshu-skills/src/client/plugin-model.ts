/** 元枢后台工作台插件管理的数据类型。 */
export interface WorkbenchPlugin {
  readonly id: string
  readonly pluginKey: string
  readonly name: string
  readonly scope: 'global' | 'tenant'
  readonly category: string
  readonly description: string
  readonly icon: string
  readonly mandatory: boolean
  readonly published: boolean
  readonly tenantEnabled: boolean | undefined
  readonly allowedVersionRange: string
}

/** 插件基本信息的完整更新字段。 */
export interface PluginFields {
  readonly name: string
  readonly category: string
  readonly description: string
  readonly icon: string
  readonly mandatory: boolean
  readonly published: boolean
}

/** 创建插件时提交的后台字段。 */
export interface WorkbenchPluginInput extends PluginFields {
  readonly plugin_key: string
  readonly scope: 'global' | 'tenant'
  readonly owner_tenant_id?: number
}

/** 版本上传和编辑共用的完整字段。 */
export interface VersionFields {
  readonly version: string
  readonly workbenchVersionRange: string
  readonly releaseNotes: string
  readonly published: boolean
  readonly recommended: boolean
}

/** 插件的已上传版本。 */
export interface PluginVersion extends VersionFields {
  readonly id: string
  readonly pluginId: string
  readonly filename: string
}

/** 插件详情与已上传版本。 */
export interface PluginDetail {
  readonly plugin: WorkbenchPlugin
  readonly versions: readonly PluginVersion[]
}

/** 管理清单查询参数。 */
export interface PluginQuery {
  readonly keyword: string
  readonly page: number
}

/** 后台插件列表接口允许的最大分页大小。 */
export const PLUGIN_PAGE_SIZE = 100

/** 管理清单分页结果及后台授权标记。 */
export interface PluginList {
  readonly list: readonly WorkbenchPlugin[]
  readonly total: number
  readonly platformAdmin: boolean
}

/** 新插件或已有插件的版本上传字段。 */
export interface PluginVersionInput {
  readonly version: string
  readonly workbenchVersionRange: string
  readonly releaseNotes: string
  readonly file: File
}

/** 插件配置和上传表单的受控字段。 */
export interface PluginDraft {
  readonly pluginKey: string
  readonly name: string
  readonly scope: 'global' | 'tenant'
  readonly category: string
  readonly description: string
  readonly icon: string
  readonly ownerTenantId: string
  readonly mandatory: boolean
  readonly published: boolean
  readonly version: string
  readonly workbenchVersionRange: string
  readonly releaseNotes: string
  readonly file: File | undefined
  readonly versionPublished: boolean
  readonly recommended: boolean
  readonly tenantEnabled: boolean
  readonly allowedVersionRange: string
}

/** 操作目标随弹窗一起保存，创建的插件 ID 用于上传失败后的恢复。 */
export type PluginEditor =
  | { readonly kind: 'create'; readonly createdId?: string }
  | { readonly kind: 'upload' | 'edit' | 'delete' | 'tenant'; readonly plugin: WorkbenchPlugin }
  | { readonly kind: 'version' | 'deleteVersion'; readonly plugin: WorkbenchPlugin; readonly version: PluginVersion }
