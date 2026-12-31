/** 聊天展示口径的纯函数：会话筛选分组、通讯录聚合与时间大小格式化，不依赖网络或组件。 */
import type { Line, Person, Room, WindowState } from './model.ts'

/**
 * 校验分页进度与可见范围，禁止把另一次入群的缓存带到本次。
 * @param membership - 当前成员关系的标识。
 * @param current - 上一页同步后的本地消息窗口，首次加载时为空。
 * @param page - 服务端返回的本页消息和游标。
 * @returns 去重且按消息序号排列的新窗口。
 */
export function mergePage(membership: string, current: WindowState | undefined, page: {
  readonly membership_id: string
  readonly next_seq: number
  readonly version: number
  readonly reset: boolean
  readonly has_more: boolean
  readonly items: readonly Line[]
}): WindowState {
  if (page.membership_id !== membership || (current && current.membership !== membership)) throw new Error('membership')
  const previous = page.reset ? undefined : current
  let seq = previous?.next ?? page.next_seq - page.items.length
  for (const item of page.items) if (item.seq !== ++seq) throw new Error('gap')
  if (seq !== page.next_seq || (page.has_more && !page.items.length)) throw new Error('cursor')
  return { membership, version: page.version, next: seq, items: [...(previous?.items ?? []), ...page.items] }
}

/**
 * 按关键词过滤会话；关键词命中名称或预览，匹配不区分大小写。
 * @param rooms - 服务端返回的会话列表。
 * @param keyword - 搜索框关键词，空串表示不过滤。
 * @returns 过滤后的会话，保持服务端顺序。
 */
export function filterRooms(rooms: readonly Room[], keyword: string): readonly Room[] {
  const key = keyword.trim().toLowerCase()
  if (!key) return rooms
  return rooms.filter(room => room.name.toLowerCase().includes(key)
    || room.preview.toLowerCase().includes(key))
}

/**
 * 把会话按置顶拆成两组，保持各自的相对顺序。
 * @param rooms - 已过滤的会话列表。
 * @returns 置顶与非置顶两组。
 */
export function splitPinned(rooms: readonly Room[]): { pinned: readonly Room[]; rest: readonly Room[] } {
  return {
    pinned: rooms.filter(room => room.pinned),
    rest: rooms.filter(room => !room.pinned),
  }
}

/**
 * 把通讯录按部门聚合并保留首次出现顺序。
 * @param people - 服务端返回的通讯录。
 * @returns 按部门分组的员工列表。
 */
export function groupDirectory(people: readonly Person[]): readonly { department: string; people: readonly Person[] }[] {
  const groups: { department: string; people: Person[] }[] = []
  const index = new Map<string, number>()
  for (const person of people) {
    const at = index.get(person.department)
    if (at === undefined) {
      index.set(person.department, groups.length)
      groups.push({ department: person.department, people: [person] })
    } else {
      const group = groups[at]
      if (group !== undefined) group.people.push(person)
    }
  }
  return groups
}

/**
 * 按关键词过滤通讯录，命中姓名、部门或岗位。
 * @param people - 服务端返回的通讯录。
 * @param keyword - 搜索关键词，空串表示不过滤。
 * @returns 过滤后的通讯录。
 */
export function filterPeople(people: readonly Person[], keyword: string): readonly Person[] {
  const key = keyword.trim().toLowerCase()
  if (!key) return people
  return people.filter(person => [person.name, person.department, person.position]
    .some(field => field.toLowerCase().includes(key)))
}

const stamp = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hour12: false })
const day = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', year: 'numeric', month: 'long',
  day: 'numeric', hour12: false })
const clock = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit',
  hour12: false })

/** 北京时间月日时分，用于会话列表与消息行。 */
export function formatStamp(iso: string): string {
  return stamp.format(new Date(iso))
}

/** 消息区日期分隔，按北京时间自然日。 */
export function formatDay(iso: string): string {
  return day.format(new Date(iso))
}

/** 消息行时间，只显示时分。 */
export function formatClock(iso: string): string {
  return clock.format(new Date(iso))
}

/**
 * 判断两个时间是否为北京时间的同一天，用于日期分隔渲染。
 * @param a - 前一条消息时间。
 * @param b - 后一条消息时间。
 * @returns 是否同一天。
 */
export function sameDay(a: string, b: string): boolean {
  return formatDay(a) === formatDay(b)
}

/** 附件大小的中文口径；超过 1MB 用 MB，其余 KB。 */
export function formatSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`
  return `${Math.max(1, Math.round(bytes / 1024))} KB`
}

/** 附件消息展示名；撤回与无附件名时回退到正文。 */
export function lineTitle(line: Line): string {
  return line.recalled ? '消息已撤回' : line.file_name || line.content
}

/** 附件类别的中文含义，未标注类别时按文件名后缀宽松判断。 */
export function categoryLabel(line: Line): string {
  const labels: Record<NonNullable<Line['category']>, string> = {
    image: '图片', graph: '图形', document: '文档', audio: '音频', video: '视频', archive: '压缩包', other: '文件',
  }
  return line.category ? labels[line.category] : '文件'
}

/**
 * 引用条摘要：附件消息给文件名，文本消息截到 80 字以内。
 * @param line - 被引用的消息。
 * @returns 展示在引用条里的单行摘要。
 */
export function quoteSummary(line: Pick<Line, 'file_name' | 'content'>): string {
  if (line.file_name !== undefined && line.file_name !== '') return `[文件] ${line.file_name}`
  return line.content.length > 80 ? `${line.content.slice(0, 80)}…` : line.content
}
