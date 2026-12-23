/** 元枢工作台插件管理表单的纯函数转换与校验。 */
import type { PluginDraft, PluginEditor, PluginFields, PluginVersionInput, WorkbenchPluginInput } from './plugin-model.ts'

/** 空白配置表单，发布状态默认为草稿。 */
export const EMPTY_PLUGIN_DRAFT: PluginDraft = {
  pluginKey: '', name: '', scope: 'global', category: '', description: '', icon: '', ownerTenantId: '',
  mandatory: false, published: false, version: '', workbenchVersionRange: '', releaseNotes: '', file: undefined,
  versionPublished: false, recommended: false, tenantEnabled: false, allowedVersionRange: '',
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
    mandatory: plugin.mandatory, published: plugin.published, tenantEnabled: plugin.tenantEnabled === true,
    allowedVersionRange: plugin.allowedVersionRange }
  if (editor.kind !== 'version') return draft
  return { ...draft, version: editor.version.version, workbenchVersionRange: editor.version.workbenchVersionRange,
    releaseNotes: editor.version.releaseNotes, versionPublished: editor.version.published, recommended: editor.version.recommended }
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
    if (!/^[a-z][a-z0-9._-]{0,63}$/u.test(draft.pluginKey.trim())) return '插件标识须以小写字母开头，最多 64 个字符'
    if (draft.scope === 'tenant' && !/^[1-9]\d*$/u.test(draft.ownerTenantId.trim())) return '请填写有效的所属租户 ID'
    if (draft.scope === 'tenant') {
      const ownerTenantId = BigInt(draft.ownerTenantId)
      if (ownerTenantId > BigInt(Number.MAX_SAFE_INTEGER)) return '所属租户 ID 超出有效范围'
    }
  }
  if (editor.kind === 'create' || editor.kind === 'upload') {
    if (!isStrictSemVer(draft.version.trim())) return '请填写严格语义版本号，例如 1.2.0'
    if (draft.file === undefined) return '请选择插件 ZIP 包'
    if (!draft.file.name.toLowerCase().endsWith('.zip')) return '请选择 ZIP 格式的插件包'
    if (draft.file.size === 0) return '插件 ZIP 包不能为空'
  }
  return undefined
}

/**
 * 提取完整的可编辑插件字段，保留显式 false 和空字符串。
 * @param draft - 配置草稿。
 * @returns 后台更新字段。
 */
export function pluginFieldsFromDraft(draft: PluginDraft): PluginFields {
  return { name: draft.name.trim(), category: draft.category.trim(), description: draft.description.trim(),
    icon: draft.icon.trim(), mandatory: draft.mandatory, published: draft.published }
}

/**
 * 把已校验的创建草稿转换为后台字段。
 * @param draft - 创建草稿。
 * @returns 后台创建字段。
 */
export function pluginInputFromDraft(draft: PluginDraft): WorkbenchPluginInput {
  return { ...pluginFieldsFromDraft(draft), plugin_key: draft.pluginKey.trim(), scope: draft.scope,
    ...(draft.scope === 'tenant' ? { owner_tenant_id: Number(draft.ownerTenantId) } : {}) }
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
