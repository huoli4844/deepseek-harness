/** 航宇待办领域模型与输入校验；不依赖存储、网络或界面。 */
import { localized, type HostLanguage } from './locale.ts'

/** 一条航宇租户本机待办。 */
export interface HangyuTodoItem {
  readonly priority?: Priority | null
  readonly id: string
  readonly title: string
  readonly dueAt: string | null
  readonly note: string | null
  readonly done: boolean
  readonly remindedAt: string | null
  readonly createdAt: string
  readonly updatedAt: string
}

/** 新增航宇待办的输入。 */
export interface HangyuTodoDraft {
  readonly priority?: Priority | null
  readonly title: string
  readonly dueAt: string | null
  readonly note: string | null
}

/** 航宇待办可修改的字段。 */
export interface HangyuTodoPatch {
  readonly priority?: Priority | null
  readonly title?: string
  readonly dueAt?: string | null
  readonly note?: string | null
  readonly done?: boolean
}

/** 航宇本机清单的优先级，未指定时保留空值。 */
export type Priority = 'P0' | 'P1' | 'P2' | 'P3' | '高' | '中' | '低'

/**
 * 校验独立字段，缺省表示保留，显式空值表示清除。
 * @param raw - 原始优先级字段。
 * @param language - 当前 Host 文案语言，默认中文。
 * @returns 待写入的优先级补丁。
 */
export function priorityPatch(raw: unknown, language: HostLanguage = 'zh'): { readonly priority?: Priority | null } {
  if (raw === undefined) return {}
  if (raw === null || raw === '') return { priority: null }
  if (raw === '高' || raw === '中' || raw === '低' || raw === 'P0' || raw === 'P1' || raw === 'P2' || raw === 'P3') return { priority: raw }
  throw new Error(localized(language, '优先级请选择 P0 至 P3 或高、中、低', 'Priority must be P0 to P3 or High, Medium, or Low'))
}

/** 只拆分标题边界的明确标记，保留正文中的业务用词。 */
export function splitPriority(title: string) {
  const code = /^(?:[【[(（]\s*(P[0-3])(?:\s*[·|：:-]\s*([^】\])）]+))?[】\])）]|(P[0-3])(?=[\s:：-]))[\s:：-]*/iu.exec(title)
  if (code) {
    const name = `${code[2] ? `【${code[2].trim()}】` : ''}${title.slice(code[0].length)}`
    if (name) return { title: name, priority: priorityPatch((code[1] ?? code[3])?.toUpperCase()).priority ?? null }
  }
  const tag = /^(?:[【[(（]\s*(?:优先级\s*[:：]?\s*)?([高中低]|紧急)(?:优先级)?\s*[】\])）]|(?:优先级\s*[:：]\s*([高中低])|([高中低])优先级)(?=\s|[:：-]))[\s:：-]*/u
  const suffix = /\s*[【[(（]\s*(?:优先级\s*[:：]?\s*)?([高中低]|紧急)(?:优先级)?\s*[】\])）]$/u
  const match = tag.exec(title) ?? suffix.exec(title)
  const clean = match && title.replace(match[0], '').trim()
  if (!match || !clean) return { title, priority: null }
  const level = match[1] ?? match[2] ?? match[3]
  return { title: clean, priority: priorityPatch(level === '紧急' ? '高' : level).priority ?? null }
}

/**
 * 校验并规范化待办标题。
 * @param raw - 原始标题字段。
 * @param language - 当前 Host 文案语言，默认中文。
 * @returns 去除首尾空白后的标题。
 */
export function normalizeHangyuTodoTitle(raw: unknown, language: HostLanguage = 'zh'): string {
  if (typeof raw !== 'string') throw new Error(localized(language, '待办标题必须是文本', 'Todo title must be text'))
  const title = raw.trim()
  if (title === '') throw new Error(localized(language, '待办标题不能为空', 'Todo title cannot be empty'))
  if (title.length > 120) throw new Error(localized(language, '待办标题最多 120 个字符', 'Todo title must be at most 120 characters'))
  return title
}

/**
 * 校验并规范化待办时间；空值表示没有时间节点。
 * @param raw - 原始时间字段。
 * @param language - 当前 Host 文案语言，默认中文。
 * @returns ISO 8601 时间或 null。
 */
export function normalizeHangyuTodoDueAt(raw: unknown, language: HostLanguage = 'zh'): string | null {
  if (raw === undefined || raw === null || raw === '') return null
  if (typeof raw !== 'string') throw new Error(localized(language, '截止时间必须是文本', 'Due time must be text'))
  const time = Date.parse(raw)
  if (Number.isNaN(time)) {
    throw new Error(localized(language, '截止时间无法识别，请使用 ISO 8601 格式', 'Due time is not recognized; use ISO 8601 format'))
  }
  return new Date(time).toISOString()
}

/**
 * 校验并规范化待办说明。
 * @param raw - 原始说明字段。
 * @param language - 当前 Host 文案语言，默认中文。
 * @returns 去除首尾空白后的说明或 null。
 */
export function normalizeHangyuTodoNote(raw: unknown, language: HostLanguage = 'zh'): string | null {
  if (raw === undefined || raw === null) return null
  if (typeof raw !== 'string') throw new Error(localized(language, '待办说明必须是文本', 'Todo note must be text'))
  const note = raw.trim()
  if (note === '') return null
  if (note.length > 500) throw new Error(localized(language, '待办说明最多 500 个字符', 'Todo note must be at most 500 characters'))
  return note
}

/** 检查磁盘值是否为完整的航宇待办条目。 */
export function isHangyuTodoItem(value: unknown): value is HangyuTodoItem {
  if (!isRecord(value)) return false
  const item = value
  if (item.priority != null && (typeof item.priority !== 'string'
    || !['高', '中', '低', 'P0', 'P1', 'P2', 'P3'].includes(item.priority))) return false
  return typeof item.id === 'string' && typeof item.title === 'string'
    && (item.dueAt === null || typeof item.dueAt === 'string')
    && (item.note === null || typeof item.note === 'string')
    && typeof item.done === 'boolean'
    && (item.remindedAt === null || typeof item.remindedAt === 'string')
    && typeof item.createdAt === 'string' && typeof item.updatedAt === 'string'
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
