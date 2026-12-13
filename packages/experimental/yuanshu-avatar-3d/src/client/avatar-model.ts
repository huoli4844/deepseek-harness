/** 3D 数字人形象领域模型：状态、动画曲线与口型映射的纯定义，不依赖渲染引擎与 React。 */

/** 模型加载状态。 */
export type AvatarLoadState = 'loading' | 'ready' | 'failed'

/** 导入形象的类型：VRM 3D 模型或 2D 立绘图片。 */
export type AvatarModelKind = 'vrm' | 'image'

/** 导入形象的存储结构：类型加文件字节，两种形态共用同一个存储键。 */
export interface AvatarModelData {
  readonly kind: AvatarModelKind
  readonly bytes: ArrayBuffer
}

/** 2D 立绘支持的扩展名与 MIME 前缀。 */
const IMAGE_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.webp', '.gif']
const IMAGE_MIME_PREFIX = 'image/'

/** 判断导入文件是否可作为 2D 立绘：按 MIME 前缀或扩展名判定，与存储层无关。 */
export function isSupportedImageFile(fileName: string, mimeType: string): boolean {
  const lowerName = fileName.toLowerCase()
  return mimeType.startsWith(IMAGE_MIME_PREFIX) || IMAGE_EXTENSIONS.some(ext => lowerName.endsWith(ext))
}

/** 导入模型的本机存储标识。 */
export const AVATAR_IDB_NAME = 'yuanshu-avatar-3d'
export const AVATAR_IDB_STORE = 'models'
export const AVATAR_IDB_KEY = 'active'

/** 开发验证用的官方示例模型；生产环境以员工导入的授权模型为准。 */
export const SAMPLE_MODEL_URL = 'https://cdn.jsdelivr.net/gh/pixiv/three-vrm@v3.6.1/packages/three-vrm/examples/models/VRM1_Constraint_Twist_Sample.vrm'

/**
 * 口型开合曲线：音频均方根映射到 0..1。
 * 平方根贴合响度感知，静音归零，超响收敛到全开；供阶段二接 TTS 音频流。
 */
export function mouthOpenFromRms(rms: number): number {
  if (!Number.isFinite(rms) || rms <= 0) return 0
  return Math.min(1, Math.sqrt(rms) * 2.5)
}

/** 下一次眨眼的延迟毫秒数：随机数由参数注入以便测试，正常间隔 2..6 秒。 */
export function nextBlinkDelayMs(random: () => number = Math.random): number {
  const unit = Math.min(1, Math.max(0, random()))
  return 2000 + unit * 4000
}

/** 眨眼进度曲线：返回闭眼程度 0..1（1 为完全闭眼），总时长 240ms，前 40% 渐闭、后 60% 渐睁。 */
export function blinkProgress(elapsedMs: number): number {
  const total = 240
  if (elapsedMs <= 0 || elapsedMs >= total) return 0
  const t = elapsedMs / total
  return t <= 0.4 ? t / 0.4 : 1 - (t - 0.4) / 0.6
}

/** 待机摇摆角度（弧度）：随时间缓慢正弦摆动，幅度收敛在 ±0.06。 */
export function idleSwayAngle(elapsedSeconds: number): number {
  return Math.sin(elapsedSeconds * 1.2) * 0.06
}

/** 待机呼吸位移（米）：模型原点的缓慢上下浮动。 */
export function idleBreathOffset(elapsedSeconds: number): number {
  return Math.sin(elapsedSeconds * 0.9) * 0.01
}

/** 口型平滑系数：逐帧向目标值逼近的比例，取值 0..1。 */
export const MOUTH_SMOOTHING = 0.35

/** 双臂自然垂放角度（弧度）：VRM 标准 T-pose 手臂沿 ±X，绕 Z 轴旋转向下收拢。 */
export const RELAXED_ARM_ANGLE = 1.15

/** 手臂垂放的绕轴方向：左臂沿 +X 需负向旋转，右臂沿 -X 需正向旋转。 */
export const ARM_ROTATION_AXIS_SIGN = { left: -1, right: 1 } as const

/** 指针位移小于该像素数视为点击而非拖动（与工作台桌宠的判定一致）。 */
export const CLICK_MOVEMENT_THRESHOLD_PX = 4

/** 判定一次指针交互是否构成点击：水平与垂直位移均未超过阈值。 */
export function isClickMovement(deltaXPx: number, deltaYPx: number): boolean {
  return Math.abs(deltaXPx) < CLICK_MOVEMENT_THRESHOLD_PX && Math.abs(deltaYPx) < CLICK_MOVEMENT_THRESHOLD_PX
}

/** 桌宠窗口模式由桌面宿主写入 URL；Web 端与常规窗口内浮层保持窗口内拖动。 */
export function isPetWindowMode(): boolean {
  try { return new URLSearchParams(window.location.search).get('dsh-window-mode') === 'pet' } catch { return false }
}

/** 待办气泡展示的最大条数：桌宠窗口高度有限，超出部分由计数徽标兜底。 */
export const PET_TODO_BUBBLE_LIMIT = 6

/** 待办气泡条目：容器已标记逾期。 */
export interface PetTodoBubbleEntry {
  readonly id: string
  readonly title: string
  readonly dueAt: string | null
  readonly overdue: boolean
}

/** 待办筛选输入所需的最小字段（与元枢待办模型结构对齐）。 */
export interface PetTodoInputItem {
  readonly id: string
  readonly title: string
  readonly dueAt: string | null
  readonly done: boolean
}

/** 当前形象选择存储键：内置形象 id 或 custom（使用本机导入文件）。 */
export const AVATAR_SELECTION_KEY = 'dsh-avatar3d.selection'

/** 自定义形象的选择取值：指向本机存储中最近导入的模型或立绘。 */
export const AVATAR_SELECTION_CUSTOM = 'custom'

/** 内置形象的稳定 id，与打包资源一一对应。 */
export const BUILTIN_AVATAR_IDS = ['female-pro', 'male-cartoon', 'male-realistic', 'female-classic'] as const

/** 内置形象 id 类型。 */
export type BuiltinAvatarId = (typeof BUILTIN_AVATAR_IDS)[number]

/** 默认形象：专属职业装女士立绘。 */
export const DEFAULT_AVATAR_SELECTION: BuiltinAvatarId = 'female-pro'

/** 规范化形象选择：取值缺失或不在合法集合内时回退默认内置形象。 */
export function normalizeAvatarSelection(value: string | null | undefined): string {
  if (value === AVATAR_SELECTION_CUSTOM) return AVATAR_SELECTION_CUSTOM
  return (BUILTIN_AVATAR_IDS as readonly string[]).includes(value ?? '') ? (value as string) : DEFAULT_AVATAR_SELECTION
}

/** 读取当前形象选择；localStorage 不可用时回退默认值，与容器解耦便于测试。 */
export function readAvatarSelection(storage: Pick<Storage, 'getItem'> = window.localStorage): string {
  try { return normalizeAvatarSelection(storage.getItem(AVATAR_SELECTION_KEY)) } catch { return DEFAULT_AVATAR_SELECTION }
}

/** 形象切换通知事件名：设置分区保存后广播，浮层与桌宠即时换装。 */
export const AVATAR_SELECTION_EVENT = 'dsh-avatar3d-selection-changed'

/** 从真实待办中筛选气泡可见条目：未完成优先，逾期在前，其后按到期时间升序。 */
export function petTodoBubbleItems(items: readonly PetTodoInputItem[], now: number): readonly PetTodoBubbleEntry[] {
  const visible = items.filter(item => !item.done).flatMap((item) => {
    const time = item.dueAt === null ? NaN : Date.parse(item.dueAt)
    const overdue = Number.isFinite(time) && time < now
    const soon = Number.isNaN(time) || time <= now + 86_400_000
    return soon ? [{ id: item.id, title: item.title, dueAt: item.dueAt, overdue }] : []
  })
  return visible.sort((a, b) => Number(b.overdue) - Number(a.overdue)).slice(0, PET_TODO_BUBBLE_LIMIT)
}
