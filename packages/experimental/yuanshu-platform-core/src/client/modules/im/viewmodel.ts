/** 聊天展示口径的纯函数：会话筛选分组、通讯录聚合与时间大小格式化，不依赖网络或组件。 */
import type { Line, Person, Room, WindowState } from './model.ts'

/**
 * 校验分页进度与可见范围，禁止把另一次入群的缓存带到本次。
 * @param membership - 当前成员关系的标识。
 * @param current - 上一页同步后的本地消息窗口，首次加载时为空。
 * @param page - 服务端返回的本页消息和游标。
 * @param firstVisible - 本次成员期的可见起点，用于校验无可见行的首个窗口。
 * @returns 去重且按消息序号排列的新窗口。
 */
export function mergePage(membership: string, current: WindowState | undefined, page: {
  readonly membership_id: string
  readonly next_seq: number
  readonly skipped_seq_count?: number | undefined
  readonly latest_seq?: number | undefined
  readonly version: number
  readonly reset: boolean
  readonly has_more: boolean
  readonly items: readonly Line[]
}, firstVisible = 1): WindowState {
  if (page.membership_id !== membership || (current && current.membership !== membership)) throw new Error('membership')
  const previous = page.reset ? undefined : current
  // 首次和重置页只计算页内缺号，增量页从本端已确认序号开始计数。
  const first = page.items[0]
  let seq = previous?.next ?? (first?.seq ?? firstVisible) - 1
  let skipped = 0
  for (const item of page.items) {
    if (item.seq < firstVisible || item.seq <= 0 || item.seq <= seq) throw new Error('order')
    skipped += item.seq - seq - 1
    seq = item.seq
  }
  // 末尾全不可见时，只有最新序号与缺号数都得到服务端确认才允许推进。
  if (seq < page.next_seq && !page.has_more && page.next_seq === page.latest_seq) {
    skipped += page.next_seq - seq
    seq = page.next_seq
  }
  if (skipped !== (page.skipped_seq_count ?? 0)) throw new Error('gap')
  if (page.latest_seq !== undefined && (seq > page.latest_seq || page.has_more !== (seq < page.latest_seq))) {
    throw new Error('progress')
  }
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

const monthDay = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', month: 'long', day: 'numeric' })
const yearOf = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', year: 'numeric' })

/** 微信式时间分隔阈值：相邻消息间隔达到 5 分钟才插入时间条。 */
export const DIVIDER_GAP_MS = 5 * 60 * 1000

/**
 * 判断当前消息上方是否需要时间分隔条：首条、跨自然日或与上一条间隔 5 分钟以上。
 * @param previous - 上一条消息时间（ISO 字符串），首条传 undefined。
 * @param current - 当前消息时间。
 * @returns 是否渲染时间条。
 */
export function needsDivider(previous: string | undefined, current: string): boolean {
  if (previous === undefined) return true
  if (!sameDay(previous, current)) return true
  return new Date(current).getTime() - new Date(previous).getTime() >= DIVIDER_GAP_MS
}

/**
 * 微信式时间条文案：当天显示时分，昨天显示「昨天 HH:mm」，
 * 同年更早显示「M月D日 HH:mm」，跨年显示「YYYY年M月D日 HH:mm」。
 * @param iso - 消息时间。
 * @param now - 参照当前时间，测试可注入。
 * @returns 时间条文本。
 */
export function formatDivider(iso: string, now: Date = new Date()): string {
  const at = new Date(iso)
  const hm = clock.format(at)
  if (sameDay(iso, now.toISOString())) return hm
  const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000)
  if (sameDay(iso, yesterday.toISOString())) return `昨天 ${hm}`
  const label = yearOf.format(at) === yearOf.format(now) ? monthDay.format(at) : day.format(at)
  return `${label} ${hm}`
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

/** 图片灯箱视图：缩放倍率（1 表示适应窗口）、相对舞台中心的平移量与顺时针旋转角度。 */
export interface ImageView {
  readonly scale: number
  readonly x: number
  readonly y: number
  readonly rotation: number
}

/** 灯箱缩放倍率下限。 */
export const IMAGE_ZOOM_MIN = 0.25
/** 灯箱缩放倍率上限。 */
export const IMAGE_ZOOM_MAX = 8
/** 灯箱按钮与键盘单次缩放步进。 */
export const IMAGE_ZOOM_STEP = 1.25
/** 灯箱初始视图：适应窗口、无偏移、不旋转。 */
export const IMAGE_VIEW_FIT: ImageView = { scale: 1, x: 0, y: 0, rotation: 0 }

/**
 * 把缩放倍率夹到灯箱允许区间。
 * @param scale - 目标倍率。
 * @returns 夹取后的倍率。
 */
export function clampImageZoom(scale: number): number {
  return Math.min(IMAGE_ZOOM_MAX, Math.max(IMAGE_ZOOM_MIN, scale))
}

/**
 * 以指定屏幕点为锚缩放：锚点相对舞台中心的偏移为 (px, py)，缩放后该点停在原处。
 * @param view - 当前视图。
 * @param nextScale - 目标缩放倍率，内部会夹到上下限。
 * @param px - 锚点相对舞台中心的横向偏移。
 * @param py - 锚点相对舞台中心的纵向偏移。
 * @returns 缩放后的新视图。
 */
export function zoomImageAt(view: ImageView, nextScale: number, px: number, py: number): ImageView {
  const scale = clampImageZoom(nextScale)
  const ratio = scale / view.scale
  return { scale, x: px - (px - view.x) * ratio, y: py - (py - view.y) * ratio, rotation: view.rotation }
}

/**
 * 顺时针或逆时针旋转 90°，同时把平移量转到旋转后的屏幕方向，避免放大后旋转位置跳变。
 * @param view - 当前视图。
 * @param direction - 1 顺时针，-1 逆时针。
 * @returns 旋转后的新视图。
 */
export function rotateImageView(view: ImageView, direction: 1 | -1): ImageView {
  const rotation = (view.rotation + direction * 90 + 360) % 360
  return direction === 1
    ? { scale: view.scale, x: -view.y, y: view.x, rotation }
    : { scale: view.scale, x: view.y, y: -view.x, rotation }
}

/** 会话列表栏宽度下限（像素）。 */
export const LIST_WIDTH_MIN = 220
/** 会话列表栏宽度上限（像素）。 */
export const LIST_WIDTH_MAX = 480
/** 会话列表栏默认宽度（像素）。 */
export const LIST_WIDTH_DEFAULT = 280

/**
 * 把会话列表栏宽度夹到允许区间并取整。
 * @param px - 目标宽度（像素）。
 * @returns 夹取后的宽度。
 */
export function clampListWidth(px: number): number {
  return Math.min(LIST_WIDTH_MAX, Math.max(LIST_WIDTH_MIN, Math.round(px)))
}

/** 附件下载策略：桌面端走原生落盘（可指定聊天文件夹），Web 端走浏览器下载。 */
export type DownloadStrategy =
  | { readonly kind: 'native'; readonly directory?: string }
  | { readonly kind: 'browser' }

/**
 * 按平台能力与聊天文件夹配置决定下载通道。
 * @param hasNative - 宿主是否注入了原生文件操作。
 * @param folder - 用户配置的聊天文件夹路径（可为空串）。
 * @returns 原生下载附带文件夹（未配置时省略，用系统下载目录），否则浏览器下载。
 */
export function downloadStrategy(hasNative: boolean, folder: string): DownloadStrategy {
  if (!hasNative) return { kind: 'browser' }
  const directory = folder.trim()
  return directory === '' ? { kind: 'native' } : { kind: 'native', directory }
}

/**
 * 语音消息判定：服务端把 webm 归为视频，这里按业务命名与音频类别、扩展名共同识别。
 * @param line - 待判定的消息。
 * @returns 是否为语音消息。
 */
export function isVoice(line: Line) {
  if (line.category === 'audio') return true
  const name = line.file_name ?? ''
  return name.startsWith('语音消息') || /\.(webm|m4a|mp3|amr|aac|ogg|wav)$/i.test(name)
}

/** 图片扩展名：后台类别缺失或归类为 other 时仍按图片气泡展示。 */
const IMAGE_NAME = /\.(png|jpe?g|gif|webp|bmp|avif|svg)$/i
/** 视频扩展名：后台类别缺失或归类不准时仍按视频气泡展示。 */
const VIDEO_NAME = /\.(mp4|mov|m4v|webm|mkv|avi|3gp|flv|mpe?g)$/i

/**
 * 图片消息判定：优先后台类别，再结合 MIME 与扩展名兜底，语音不参与。
 * @param line - 待判定的消息。
 * @returns 是否为图片消息。
 */
export function isImageLine(line: Line): boolean {
  if (isVoice(line)) return false
  if (line.category === 'image') return true
  if (line.category === 'video') return false
  const name = line.file_name ?? ''
  return line.media_type?.toLowerCase().startsWith('image/') === true || IMAGE_NAME.test(name)
}

/**
 * 视频消息判定：除后台 video 类别外，按 MIME 与扩展名兜底，语音（webm）优先排除。
 * @param line - 待判定的消息。
 * @returns 是否为视频消息。
 */
export function isVideoLine(line: Line): boolean {
  if (isVoice(line)) return false
  if (line.category === 'image') return false
  if (line.category === 'video') return true
  const name = line.file_name ?? ''
  return line.media_type?.toLowerCase().startsWith('video/') === true || VIDEO_NAME.test(name)
}

/** 查看器支持的媒体类型：图片与视频。 */
export type MediaKind = 'image' | 'video'

/** 媒体查看器条目：来自消息列表的可预览图片或视频。 */
export interface MediaItem {
  readonly line: Line
  readonly kind: MediaKind
}

/**
 * 从消息列表中提取可预览的图片与视频消息（排除语音与已撤回消息），保持消息流顺序。
 * @param lines - 当前会话已加载的消息。
 * @returns 媒体序列。
 */
export function mediaItems(lines: readonly Line[]): MediaItem[] {
  const result: MediaItem[] = []
  for (const line of lines) {
    if (line.recalled) continue
    if (line.file_name === undefined || line.file_name === '') continue
    if (isImageLine(line)) {
      result.push({ line, kind: 'image' })
    } else if (isVideoLine(line)) {
      result.push({ line, kind: 'video' })
    }
  }
  return result
}
