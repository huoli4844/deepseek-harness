/** 编辑与删除的会话草稿投影；仅保存目标摘要和允许的表单字段，不含后台地址或凭证。 */
import { field } from './model.ts'
import { dynamicPrefill, parseDynamicField, type DynamicField } from './dynamic-record.ts'

/** 人工复核的单条记录变更。 */
export interface RecordChangeDraft {
  readonly id: string
  readonly kind: 'edit' | 'delete'
  readonly title: string
  readonly target: string
  readonly fields: readonly DynamicField[]
  readonly original: Readonly<Record<string, string>>
  readonly content: Readonly<Record<string, string>>
  readonly completed?: boolean
  readonly uncertain?: boolean
}

/** 校验宿主投影，禁止客户端接收执行地址与任意动作。 */
export function parseRecordChangeDraft(value: unknown): RecordChangeDraft | undefined {
  const id = field(value, 'id'), kind = field(value, 'kind'), title = field(value, 'title')
  const target = field(value, 'target'), fields = field(value, 'fields')
  if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/u.test(id)
    || (kind !== 'edit' && kind !== 'delete') || typeof title !== 'string' || title.length > 128
    || typeof target !== 'string' || target.length > 300 || !Array.isArray(fields) || fields.length > 100
    || (kind === 'edit' && fields.length === 0)) return
  const parsed = fields.map(parseDynamicField)
  if (parsed.some(item => item === undefined)) return
  const definitions = parsed.filter((item): item is DynamicField => item !== undefined)
  return { id, kind, title, target, fields: definitions,
    original: dynamicPrefill(definitions, field(value, 'original')),
    content: dynamicPrefill(definitions, field(value, 'content')),
    ...(field(value, 'completed') === true ? { completed: true } : {}),
    ...(field(value, 'uncertain') === true ? { uncertain: true } : {}) }
}
