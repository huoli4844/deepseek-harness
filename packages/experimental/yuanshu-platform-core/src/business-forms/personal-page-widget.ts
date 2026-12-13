/** 个人页卡片共享校验：宿主与客户端使用相同白名单，拒绝非法字段且不执行网络或模型代码。 */
import { z } from 'zod'
import type { PersonalWidget } from './personal-page-model.ts'
const field = z.string().regex(/^[A-Za-z0-9_-]{1,40}$/u)
const schema = z.object({
  id: z.string().trim().min(1).max(128), type: z.enum(['labor-month', 'member-labor', 'headcount', 'data-query']),
  period: z.enum(['week', 'month']).optional(), memberId: z.number().int().positive().optional(),
  memberName: z.string().max(200).optional(), hidden: z.boolean().optional(),
  path: z.string().regex(/^\/api\/v1\/[A-Za-z0-9/._{}-]{1,180}$/u).optional(),
  params: z.record(field, z.union([z.string().max(200), z.number().finite(), z.boolean()])).optional(),
  title: z.string().max(40).optional(), view: z.enum(['table', 'stats', 'bar']).optional(),
  aggregate: z.enum(['sum', 'avg', 'max', 'min', 'count']).optional(), groupBy: field.optional(),
  columns: z.array(field).max(8).optional(), labels: z.record(field, z.string().trim().min(1).max(20)).optional(),
}).strict()
/** 校验并归一参数类型，缺少 id 由草稿入口显式补齐，历史保存值不默默生成新身份。 */
export function normalizePersonalWidget(input: unknown): PersonalWidget | undefined {
  const result = schema.safeParse(input)
  if (!result.success) return
  const value = result.data
  if (Object.keys(value.params ?? {}).length > 10 || Object.keys(value.labels ?? {}).length > 20) return
  if (value.type === 'data-query' ? !value.path : value.path !== undefined || value.params !== undefined) return
  if (value.groupBy !== undefined && (value.type !== 'data-query' || value.view !== 'bar')) return
  return { id: value.id, type: value.type,
    ...(value.period === undefined ? {} : { period: value.period }),
    ...(value.memberId === undefined ? {} : { memberId: value.memberId }),
    ...(value.memberName === undefined ? {} : { memberName: value.memberName }),
    ...(value.hidden === undefined ? {} : { hidden: value.hidden }),
    ...(value.path === undefined ? {} : { path: value.path }),
    ...(value.params === undefined ? {} : { params: Object.fromEntries(
      Object.entries(value.params).map(([key, raw]) => [key, String(raw)])) }),
    ...(value.title === undefined ? {} : { title: value.title }), ...(value.view === undefined ? {} : { view: value.view }),
    ...(value.aggregate === undefined ? {} : { aggregate: value.aggregate }),
    ...(value.groupBy === undefined ? {} : { groupBy: value.groupBy }),
    ...(value.columns === undefined ? {} : { columns: value.columns }), ...(value.labels === undefined ? {} : { labels: value.labels }),
  }
}
/** 草稿整组校验：缺省 ID 由宿主提供，非法或重复卡片明确报错，禁止静默过滤或截断。 */
export function preparePersonalWidgets(input: readonly unknown[], makeId: () => string): readonly PersonalWidget[] {
  if (input.length === 0 || input.length > 10) throw new Error('个人页卡片数量须为 1 至 10 张')
  const ids = new Set<string>()
  return input.map((raw, index) => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error(`第 ${index + 1} 张卡片格式不正确`)
    const supplied: unknown = Reflect.get(raw, 'id')
    const value = normalizePersonalWidget({ ...raw, id: supplied === undefined ? makeId() : supplied })
    if (!value) throw new Error(`第 ${index + 1} 张卡片配置无效，请核对类型、接口路径和字段配置`)
    if (ids.has(value.id)) throw new Error(`第 ${index + 1} 张卡片的标识重复`)
    ids.add(value.id)
    return value
  })
}
