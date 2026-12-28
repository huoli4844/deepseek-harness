/** 元枢市场后台条目管理视图模型：纯函数生成草稿、比较变更并映射失败说明。 */
import type { AgentEditDraft, AgentUpdatePayload, CatalogAdminTarget, DictOption, SkillDetail,
  SkillEditDraft, SkillUpdatePayload } from './catalog-admin-model.ts'

const TAG_SEPARATOR = /[,，、;；]/u

/**
 * 把后台技能详情转换为编辑草稿。
 * @param detail - 归一化技能详情。
 * @returns 编辑表单初值。
 */
export function skillDraftFromDetail(detail: SkillDetail): SkillEditDraft {
  return {
    displayName: detail.displayName,
    description: detail.description,
    category: detail.category,
    version: detail.version,
    tags: detail.tags,
    content: detail.content,
    author: detail.author,
  }
}

/**
 * 解析逗号或顿号分隔的标签文本并去重。
 * @param input - 用户输入的标签文本。
 * @returns 去重后的标签列表。
 */
export function parseTagText(input: string): readonly string[] {
  const seen = new Set<string>()
  const tags: string[] = []
  for (const raw of input.split(TAG_SEPARATOR)) {
    const tag = raw.trim()
    if (tag === '' || seen.has(tag)) continue
    seen.add(tag)
    tags.push(tag)
  }
  return tags
}

/**
 * 格式化标签列表为可编辑文本。
 * @param tags - 标签列表。
 * @returns 逗号分隔的标签文本。
 */
export function formatTagText(tags: readonly string[]): string {
  return tags.join(', ')
}

/**
 * 校验技能编辑草稿。
 * @param draft - 当前草稿。
 * @returns 首个可修正错误，无错误时返回 undefined。
 */
export function validateSkillDraft(draft: SkillEditDraft): string | undefined {
  if (draft.displayName.trim() === '') return '请填写技能显示名称'
  return undefined
}

/**
 * 对比技能详情与编辑草稿，只返回发生变化的字段。
 * @param detail - 打开弹窗时读取的详情。
 * @param draft - 用户修改后的草稿。
 * @returns 待提交的变更字段；未修改时返回 undefined。
 */
export function skillUpdatePayload(detail: SkillDetail, draft: SkillEditDraft): SkillUpdatePayload | undefined {
  const payload: {
    display_name?: string
    description?: string
    category?: string
    version?: string
    tags?: string
    content?: string
    author?: string
  } = {}
  if (draft.displayName.trim() !== detail.displayName.trim()) payload.display_name = draft.displayName.trim()
  if (draft.description.trim() !== detail.description.trim()) payload.description = draft.description.trim()
  if (draft.category.trim() !== detail.category.trim()) payload.category = draft.category.trim()
  if (draft.version.trim() !== detail.version.trim()) payload.version = draft.version.trim()
  const tags = parseTagText(draft.tags).join(', ')
  if (tags !== parseTagText(detail.tags).join(', ')) payload.tags = tags
  if (draft.content !== detail.content) payload.content = draft.content
  if (draft.author.trim() !== detail.author.trim()) payload.author = draft.author.trim()
  return Object.keys(payload).length === 0 ? undefined : payload
}

/**
 * 把后台智能体卡片转换为编辑草稿。
 * @param target - 当前智能体卡片信息。
 * @returns 编辑表单初值。
 */
export function agentDraftFromTarget(target: CatalogAdminTarget): AgentEditDraft {
  return { name: target.name, description: target.description, tags: formatTagText(target.tags) }
}

/**
 * 校验智能体编辑草稿。
 * @param draft - 当前草稿。
 * @returns 首个可修正错误，无错误时返回 undefined。
 */
export function validateAgentDraft(draft: AgentEditDraft): string | undefined {
  if (draft.name.trim() === '') return '请填写智能体名称'
  return undefined
}

/**
 * 把智能体草稿转换为保存请求字段。
 * @param target - 当前智能体卡片信息。
 * @param draft - 用户修改后的草稿。
 * @returns 后台保存智能体请求体。
 */
export function agentUpdatePayload(target: CatalogAdminTarget, draft: AgentEditDraft): AgentUpdatePayload {
  return {
    code: target.id,
    name: draft.name.trim(),
    description: draft.description.trim(),
    tags: [...parseTagText(draft.tags)],
  }
}

/**
 * 把当前技能分类补充到字典下拉选项，避免已有值因字典缺失显示为空。
 * @param options - 后台字典选项。
 * @param current - 当前分类值。
 * @returns 包含当前值的下拉选项。
 */
export function categoryOptionsWithCurrent(options: readonly DictOption[], current: string): readonly DictOption[] {
  const value = current.trim()
  if (value === '' || options.some(option => option.value === value)) return options
  return [...options, { value, label: `${value}（当前值）` }]
}

/**
 * 把后台写请求错误映射为可展示说明。
 * @param error - 捕获的错误。
 * @param target - 当前操作目标。
 * @returns 面向用户的失败说明。
 */
export function catalogAdminErrorMessage(error: unknown, target: CatalogAdminTarget): string {
  const label = target.kind === 'skill' ? '技能' : '智能体'
  const status: unknown = typeof error === 'object' && error !== null ? Reflect.get(error, 'status') : undefined
  if (status === 401) return '元枢登录已失效，请重新登录'
  if (status === 403) return `当前账号没有${target.mode === 'delete' ? '删除' : '编辑'}${label}的权限`
  if (status === 404 && target.kind === 'agent' && target.mode === 'delete') {
    return '后台暂不支持删除智能体，请确认后台已提供删除接口'
  }
  const message = error instanceof Error ? error.message.trim() : ''
  if (message !== '' && message !== '元枢市场请求失败' && /[\u4e00-\u9fff]/u.test(message)) return message
  return target.mode === 'delete' ? `${label}删除失败，请稍后重试` : `${label}保存失败，请稍后重试`
}
