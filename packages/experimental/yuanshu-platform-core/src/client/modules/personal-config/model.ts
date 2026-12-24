/** 个人配置模型：定义可同步的设置与清单，不包含凭据、接口缓存、聊天内容或框架依赖。 */
import type { AppearancePreferences } from '../../app/appearance-preferences.ts'
import type { AssistantPreferences } from '../../app/assistant-preferences.ts'
import type { PersonalPage } from '../personal-pages/model.ts'

/** 左侧栏面板显示偏好：与 ui-sidebar 的 dsh.sidebar.panel-display.v1 结构一致。 */
export interface SidebarDisplayPreferences {
  /** 隐藏（取消固定）的面板 id。 */
  readonly unpinned: readonly string[]
  /** 用户排序的面板 id。 */
  readonly order: readonly string[]
  /** 是否隐藏「更多」菜单启动器。 */
  readonly moreHidden: boolean
}

/** 完整 JSON 配置，技能与智能体只保存使用清单，不内嵌文件或执行代码。 */
export interface PersonalConfiguration {
  readonly schemaVersion: 1
  readonly appearance: AppearancePreferences
  readonly assistant: AssistantPreferences
  /** 左侧栏面板显示偏好；旧版云端配置缺少该字段时视为未设置。 */
  readonly sidebar?: SidebarDisplayPreferences | undefined
  readonly personalPages: readonly PersonalPage[]
  readonly skills: readonly { readonly name: string; readonly modelInvocable: boolean }[]
  readonly agents: readonly { readonly id: string; readonly name?: string | undefined; readonly isDefault: boolean }[]
  /** 本机日志文件夹地址；只记录路径文本，不同步日志内容。 */
  readonly logging?: { readonly directory: string } | undefined
}
/** 同步状态可直接用于设置页，失败不伪报已保存。 */
export interface ConfigurationStatus {
  readonly phase: 'loading' | 'ready' | 'saving' | 'saved' | 'error'
  readonly message?: string
}
