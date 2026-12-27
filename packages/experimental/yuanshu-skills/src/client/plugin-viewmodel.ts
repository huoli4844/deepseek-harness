/** 元枢工作台插件管理表单的纯函数转换与校验。 */

/**
 * 判断后台插件是否对应当前本机插件：支持包名、插件标识或去掉作用域的插件标识匹配。
 * @param plugin - 后台插件。
 * @param localName - 本机插件包名。
 * @returns 匹配时为 true。
 */
export function pluginMatchesLocal(plugin: Pick<WorkbenchPlugin, 'name' | 'pluginKey'>, localName: string): boolean {
  const name = localName.trim()
  if (name === '') return false
  const unscoped = name.replace(/^@[^/]+\//u, '')
  return plugin.name.trim() === name || plugin.pluginKey.trim() === name || plugin.pluginKey.trim() === unscoped
}

/**
 * 选择后台插件用于提醒和下载的版本：优先推荐且已上架版本，其次最新已上架版本，最后最新已上传版本。
 * @param versions - 后台插件版本列表。
 * @returns 选中的版本；没有版本时返回 undefined。
 */
export function backendPluginVersion(versions: readonly PluginVersion[]): PluginVersion | undefined {
  const byNewest = (items: readonly PluginVersion[]): PluginVersion | undefined =>
    [...items].sort((left, right) => compareVersions(right.version, left.version))[0]
  return byNewest(versions.filter(version => version.published && version.recommended))
    ?? byNewest(versions.filter(version => version.published))
    ?? byNewest(versions)
}
import type { PluginDraft, PluginEditor, PluginFields, PluginRoleInput, PluginVersion, PluginVersionInput, WorkbenchPlugin,
  WorkbenchPluginInput } from './plugin-model.ts'
import { compareVersions } from './version-mismatch.ts'

/** 空白配置表单，发布状态默认为草稿。 */
export const EMPTY_PLUGIN_DRAFT: PluginDraft = {
  pluginKey: '', name: '', scope: 'global', category: '', description: '', icon: '', ownerTenantId: '',
  accessMode: 'none', roleIds: [], mandatory: false, published: false, platformShared: false, version: '',
  workbenchVersionRange: '', releaseNotes: '', file: undefined, versionPublished: false, recommended: false,
  tenantEnabled: false, allowedVersionRange: '',
}

const SEMVER_CORE = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(.*)$/u
const BUILD_IDENTIFIER = /^[0-9A-Za-z-]+$/u

function isStrictSemVer(value: string): boolean {
  const match = SEMVER_CORE.exec(value)
  if (match === null) return false
  const suffix = match[4] ?? ''
  const [preRelease, build, extraBuild] = suffix.split('+')
  if (extraBuild !== undefined) return false
  if (build !== undefined && !build.split('.').every(identifier => BUILD_IDENTIFIER.test(identifier))) return false
  const prerelease = preRelease ?? ''
  if (prerelease === '') return true
  if (!prerelease.startsWith('-')) return false
  const identifiers = prerelease.slice(1).split('.')
  return identifiers.every(identifier => identifier !== '' &&
    (!/^\d+$/u.test(identifier) || identifier.length === 1 || identifier[0] !== '0'))
}

/**
 * 为管理操作准备表单，编辑从详情保留全部更新字段。
 * @param editor - 当前操作与详情记录。
 * @returns 表单初值。
 */
export function draftForEditor(editor: PluginEditor): PluginDraft {
  if (editor.kind === 'create') return EMPTY_PLUGIN_DRAFT
  const plugin = editor.plugin
  const draft: PluginDraft = { ...EMPTY_PLUGIN_DRAFT, name: plugin.name, pluginKey: plugin.pluginKey,
    scope: plugin.scope, category: plugin.category, description: plugin.description, icon: plugin.icon,
    mandatory: plugin.mandatory, published: plugin.published, platformShared: plugin.platformShared,
    tenantEnabled: plugin.tenantEnabled === true, allowedVersionRange: plugin.allowedVersionRange }
  if (editor.kind !== 'version') return draft
  return { ...draft, version: editor.version.version, workbenchVersionRange: editor.version.workbenchVersionRange,
    releaseNotes: editor.version.releaseNotes, versionPublished: editor.version.published, recommended: editor.version.recommended }
}

function validateCreateIdentity(draft: PluginDraft): string | undefined {
  if (!/^[a-z][a-z0-9._-]{0,63}$/u.test(draft.pluginKey.trim())) return '插件标识须以小写字母开头，最多 64 个字符'
  if (draft.scope === 'tenant' && !/^[1-9]\d*$/u.test(draft.ownerTenantId.trim())) return '请选择所属租户'
  if (draft.scope === 'tenant') {
    const ownerTenantId = BigInt(draft.ownerTenantId)
    if (ownerTenantId > BigInt(Number.MAX_SAFE_INTEGER)) return '所属租户超出有效范围'
  }
  if (draft.accessMode === 'roles' && draft.roleIds.length === 0) return '请至少选择一个可访问角色'
  return undefined
}

function validatePluginVersion(draft: PluginDraft): string | undefined {
  return isStrictSemVer(draft.version.trim()) ? undefined : '请填写严格语义版本号，例如 1.2.0'
}

/**
 * 校验必填项及附件规定的插件标识、租户 ID、版本与 ZIP 文件。
 * @param editor - 当前管理操作。
 * @param draft - 用户输入。
 * @returns 首个可修正错误，无错误时返回 undefined。
 */
export function validatePluginDraft(editor: PluginEditor, draft: PluginDraft): string | undefined {
  if (editor.kind === 'delete' || editor.kind === 'deleteVersion' || editor.kind === 'tenant') return undefined
  if (editor.kind === 'version') {
    return draft.recommended && !draft.versionPublished ? '推荐版本必须同时上架' : undefined
  }
  if (editor.kind === 'create' || editor.kind === 'edit') {
    if (draft.name.trim() === '' || draft.name.trim().length > 120) return '请填写 1 至 120 个字符的插件名称'
  }
  if (editor.kind === 'create') {
    const identity = validateCreateIdentity(draft)
    if (identity !== undefined) return identity
  }
  if (editor.kind === 'create' || editor.kind === 'upload') {
    const version = validatePluginVersion(draft)
    if (version !== undefined) return version
    if (draft.file === undefined) return '请选择插件 ZIP 包'
    if (!draft.file.name.toLowerCase().endsWith('.zip')) return '请选择 ZIP 格式的插件包'
    if (draft.file.size === 0) return '插件 ZIP 包不能为空'
  }
  return undefined
}

/**
 * 校验本机插件上传弹窗的基本字段；ZIP 由宿主打包后提交，不要求用户选择文件。
 * @param draft - 用户输入。
 * @returns 首个可修正错误，无错误时返回 undefined。
 */
export function validateLocalPluginDraft(draft: PluginDraft): string | undefined {
  if (draft.name.trim() === '' || draft.name.trim().length > 120) return '请填写 1 至 120 个字符的插件名称'
  const identity = validateCreateIdentity(draft)
  if (identity !== undefined) return identity
  return validatePluginVersion(draft)
}

/**
 * 把插件接口或本机打包错误转换为可展示的失败信息。
 * @param error - 捕获的错误。
 * @returns 面向用户的失败说明。
 */
export function pluginErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    const message = error.message
    if (message.startsWith('后台插件')) return message
    if (!message.startsWith('元枢') && !message.startsWith('YuanShu') && /[\u4e00-\u9fff]/u.test(message)) return message
  }
  if (typeof error === 'object' && error !== null) {
    const status: unknown = Reflect.get(error, 'status')
    if (status === 401) return '元枢登录已失效，请重新登录'
    if (status === 403) return '当前账号没有插件管理权限'
    if (status === 409) return '插件标识或版本已存在，请刷新清单核对'
    if (status === 413) return '插件包超过后台上传限制'
    if (status === 400) return '请检查插件字段、语义版本号、兼容范围和 ZIP 包内容'
  }
  return '请求失败，结果尚未确认。请刷新插件及版本清单核对后再操作'
}

/**
 * 提取完整的可编辑插件字段，保留显式 false 和空字符串。
 * @param draft - 配置草稿。
 * @returns 后台更新字段。
 */
export function pluginFieldsFromDraft(draft: PluginDraft): PluginFields {
  return { name: draft.name.trim(), scope: draft.scope, category: draft.category.trim(), description: draft.description.trim(),
    icon: draft.icon.trim(), mandatory: draft.mandatory, published: draft.published,
    platformShared: draft.scope === 'global' ? draft.platformShared : false }
}

/**
 * 把已校验的创建草稿转换为后台字段。
 * @param draft - 创建草稿。
 * @returns 后台创建字段。
 */
export function pluginInputFromDraft(draft: PluginDraft): WorkbenchPluginInput {
  return { ...pluginFieldsFromDraft(draft), plugin_key: draft.pluginKey.trim(),
    ...(draft.scope === 'tenant' ? { owner_tenant_id: Number(draft.ownerTenantId) } : {}) }
}

/**
 * 把创建草稿转换为插件角色授权字段。
 * @param draft - 创建草稿。
 * @returns 保存角色授权所需字段。
 */
export function pluginRoleInputFromDraft(draft: PluginDraft): PluginRoleInput {
  return { tenantId: draft.scope === 'tenant' ? draft.ownerTenantId.trim() : undefined,
    accessMode: draft.accessMode, roleIds: draft.roleIds }
}

/**
 * 提取上传文件和版本字段。
 * @param draft - 版本草稿。
 * @returns 完整上传输入，缺少文件或版本时返回 undefined。
 */
export function versionInputFromDraft(draft: PluginDraft): PluginVersionInput | undefined {
  if (draft.file === undefined || draft.version.trim() === '') return undefined
  return { file: draft.file, version: draft.version.trim(), workbenchVersionRange: draft.workbenchVersionRange.trim(),
    releaseNotes: draft.releaseNotes.trim() }
}
