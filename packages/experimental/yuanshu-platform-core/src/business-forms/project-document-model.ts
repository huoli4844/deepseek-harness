/** 项目文件任务与受控字段；仅定义数据，不连接后台或依赖界面框架。 */

/** 来自模板占位符的可编辑字段；不是数据库新增字段。 */
export interface TemplateSlot {
  readonly key: string
  readonly label: string
}

/** 模板出处与原始版本摘要。 */
export interface TemplateInfo {
  readonly documentId: string
  readonly fileId: string
  readonly name: string
  readonly hash: string
  readonly slots: readonly TemplateSlot[]
  readonly excerpt: string
}

/** 用户可选择的授权范围内项目或知识库。 */
export interface DocumentOption {
  readonly id: string
  readonly name: string
}

/** 仅在人工确认后推进的文件处理状态。 */
export type DocumentStage = 'editing' | 'generated' | 'uploading' | 'uploaded' | 'failed' | 'uncertain'

/** 可在本地恢复的任务；禁止写入令牌、后台地址与连接信息。 */
export interface DocumentJob {
  readonly id: string
  readonly owner: string
  readonly session: string
  readonly template: TemplateInfo
  readonly templateBytes: string
  readonly project: DocumentOption
  readonly values: Readonly<Record<string, string>>
  readonly sources: Readonly<Record<string, string>>
  readonly fileName: string
  readonly stage: DocumentStage
  readonly generatedBytes?: string
  readonly fileId?: string
  readonly documentId?: string
  readonly destination?: { readonly collection: string; readonly directory: string }
  readonly dismissed?: boolean
  readonly updatedAt: string
}

/** 发给界面的投影不包含模板、生成文件字节及账号凭据。 */
export type DocumentView = Omit<DocumentJob, 'templateBytes' | 'generatedBytes' | 'owner' | 'session'>

/** 文件处理错误使用稳定代号，由客户端本地化。 */
export class DocumentError extends Error {
  constructor(readonly status: number, readonly key: string) { super(key) }
}

/** 从未知响应读取自有属性，拒绝原型属性。 */
export function property(value: unknown, key: string): unknown {
  return typeof value === 'object' && value !== null && Object.hasOwn(value, key) ? Reflect.get(value, key) : undefined
}

/** 标识只允许后台常用的正整数或安全字符串。 */
export function identifier(value: unknown): string {
  if (typeof value === 'number' && Number.isSafeInteger(value) && value > 0) return String(value)
  if (typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/u.test(value)) return value
  throw new DocumentError(400, 'invalid')
}

/** 本地文件名不接受目录、控制字符、隐藏路径或非 DOCX 后缀。 */
export function documentName(value: unknown): string {
  if (typeof value !== 'string' || value.length > 160 || !value.trim()
    || /[/\\:*?"<>|\p{Cc}]/u.test(value) || value.startsWith('.') || !/\.docx$/iu.test(value)) {
    throw new DocumentError(400, 'fileName')
  }
  return value.trim()
}

/** 只填写模板中实际存在的字段，不创造额外字段或默认业务值。 */
export function slotValues(slots: readonly TemplateSlot[], raw: unknown, requireFilled = false): Record<string, string> {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new DocumentError(400, 'invalid')
  if (Object.keys(raw).some(key => !slots.some(slot => slot.key === key))) throw new DocumentError(400, 'invalid')
  return Object.fromEntries(slots.map((slot) => {
    const value = property(raw, slot.key) ?? ''
    if (typeof value !== 'string' || value.length > 20_000 || /[\x00-\x08\x0b\x0c\x0e-\x1f]/u.test(value)
      || /\{\{[^{}]+\}\}/u.test(value) || (requireFilled && !value.trim())) throw new DocumentError(422, 'missing')
    return [slot.key, value]
  }))
}

/** 去掉仅宿主可访问的二进制缓存与账号信息。 */
export function documentView(job: DocumentJob): DocumentView {
  const { templateBytes: _template, generatedBytes: _generated, owner: _owner, session: _session, ...view } = job
  return view
}
