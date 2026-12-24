/** 个人配置纯校验与合并：只承认可同步字段，不执行文件安装、网络请求或框架行为。 */
import { z } from 'zod'
import { normalizePersonalPages } from '../personal-pages/validation.ts'
import type { PersonalConfiguration } from './model.ts'
const schema = z.object({
  schemaVersion: z.literal(1),
  appearance: z.object({ theme: z.enum(['dark', 'light', 'system', 'pine', 'sand', 'plum']), textSize: z.enum(['small', 'normal', 'large']) }),
  assistant: z.object({ placement: z.enum(['embedded', 'floating']), closeOnKnowledge: z.boolean(), hideOnLeave: z.boolean(), openOnEdge: z.boolean() }),
  sidebar: z.object({
    unpinned: z.array(z.string().max(200)).max(500),
    order: z.array(z.string().max(200)).max(500),
    moreHidden: z.boolean(),
  }).optional(),
  personalPages: z.array(z.unknown()).max(100),
  skills: z.array(z.object({ name: z.string().min(1).max(200), modelInvocable: z.boolean() })).max(2000),
  agents: z.array(z.object({ id: z.string().min(1).max(200), name: z.string().max(200).optional(), isDefault: z.boolean() })).max(1000),
  logging: z.object({ directory: z.string().min(1).max(4096) }).optional(),
})
/** 配置中的个人页必须全部有效，不能悄悄丢弃后再覆盖云端。 */
export function parseConfiguration(value: unknown): PersonalConfiguration | undefined {
  const result = schema.safeParse(value)
  if (!result.success) return
  const pages = normalizePersonalPages(result.data.personalPages)
  if (pages.length !== result.data.personalPages.length) return
  return { ...result.data, personalPages: pages }
}
/** 无法安装的清单仅作为使用期望保存，文件安装仍由既有包管理流程处理。 */
export function configurationJson(value: PersonalConfiguration | undefined): string {
  return value ? JSON.stringify(value, null, 2) : ''
}

/** 按键排序比较配置，服务端 JSON 字段顺序变化不应误判为保存失败。 */
export function stableConfiguration(value: unknown): string {
  const sort = (input: unknown): unknown => {
    if (Array.isArray(input)) return input.map(sort)
    if (input !== null && typeof input === 'object') return Object.fromEntries(
      Object.entries(input).sort(([a], [b]) => a.localeCompare(b)).map(([key, child]) => [key, sort(child)]))
    return input
  }
  return JSON.stringify(sort(value))
}
