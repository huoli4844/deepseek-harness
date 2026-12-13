/** 编辑与删除的会话草稿投影；仅保存目标摘要和允许的表单字段，不含后台地址或凭证。 */
import batchTemplate from './templates/batch-delete.v1.json' with { type: 'json' }
import { field } from './model.ts'
import { dynamicPrefill, parseDynamicField, type DynamicField } from './dynamic-record.ts'

/** 人工复核的单条记录变更。 */
export interface RecordChangeDraft {
  readonly id: string
  readonly kind: 'edit' | 'delete'
  readonly title: string
  readonly blocked?: boolean | undefined
  readonly impact?: readonly string[] | undefined
  readonly target: string
  readonly fields: readonly DynamicField[]
  readonly original: Readonly<Record<string, string>>
  readonly content: Readonly<Record<string, string>>
  readonly surface?: ReturnType<typeof batchDeleteSurface>
  readonly projectCode?: string
  readonly projectName?: string
  readonly projectId?: string
  readonly rows?: readonly {
    readonly blocked?: boolean | undefined
    readonly impact?: readonly string[] | undefined
    readonly projectCode?: string
    readonly projectName?: string
    readonly projectId?: string
    readonly id: string
    readonly target: string
    readonly completed: boolean
    readonly uncertain: boolean
  }[]
  readonly completed?: boolean
  readonly uncertain?: boolean
}

/** 同表删除仅接受工作台注册的多选组件，执行入口仍归人工确认按钮所有。 */
export function batchDeleteSurface(id: string) {
  return { surfaceUpdate: { surfaceId: id, components: [{ id: 'root', component: {
    RecordSelection: { template: batchTemplate.templateId, version: batchTemplate.version, rows: '/rows' },
  } }] }, beginRendering: { surfaceId: id, root: 'root' } }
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
  const rawRows = field(value, 'rows')
  const rows = []
  if (rawRows !== undefined) {
    if (JSON.stringify(field(value, 'surface')) !== JSON.stringify(batchDeleteSurface(id))) return
    if (kind !== 'delete' || !Array.isArray(rawRows) || !rawRows.length) return
    for (const item of rawRows) {
      const id = field(item, 'id'), target = field(item, 'target')
      if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/u.test(id) || typeof target !== 'string' || target.length > 300) return
      const impact = field(item, 'impact'), blocked = field(item, 'blocked')
      if (impact !== undefined && (!Array.isArray(impact) || !impact.every((line): line is string => typeof line === 'string'))) return
      const projectCode = field(item, 'projectCode'), projectName = field(item, 'projectName'), projectId = field(item, 'projectId')
      rows.push({ id, target, ...(typeof projectCode === 'string' && typeof projectName === 'string' ? { projectCode, projectName } : {}),
        ...(typeof projectId === 'string' ? { projectId } : {}), ...(blocked === true ? { blocked } : {}), ...(impact ? { impact } : {}), completed: field(item, 'completed') === true, uncertain: field(item, 'uncertain') === true })
    }
  }
  const impact = field(value, 'impact')
  if (impact !== undefined && (!Array.isArray(impact) || !impact.every((line): line is string => typeof line === 'string'))) return
  return { ...(field(value, 'blocked') === true ? { blocked: true } : {}), ...(impact ? { impact } : {}), ...(rows.length ? { rows } : {}), id, kind, title, target, fields: definitions,
    original: dynamicPrefill(definitions, field(value, 'original')),
    content: dynamicPrefill(definitions, field(value, 'content')),
    ...(field(value, 'completed') === true ? { completed: true } : {}),
    ...(field(value, 'uncertain') === true ? { uncertain: true } : {}) }
}
