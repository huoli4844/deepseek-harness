/** 表单 Schema 规范化；解析本地字段引用及无冲突 allOf，不猜测多分支或递归结构。 */
import { field } from '../../business-forms/model.ts'

function object(raw: unknown): raw is Record<string, unknown> {
  return raw !== null && typeof raw === 'object' && !Array.isArray(raw)
}
/** 引用只能指向当前规范的 components.schemas/definitions；循环引用明确不支持。 */
export function normalizeFormSchema(raw: unknown, schemas: unknown, seen: readonly string[] = []): unknown {
  if (!object(raw) || seen.length > 16) return undefined
  const ref = field(raw, '$ref')
  let resolved: Record<string, unknown> = { ...raw }
  if (typeof ref === 'string') {
    const key = /^#\/(?:components\/schemas|definitions)\/([\w.-]+)$/u.exec(ref)?.[1]
    if (!key || seen.includes(ref)) return undefined
    const base = normalizeFormSchema(field(schemas, key), schemas, [...seen, ref])
    if (!object(base)) return undefined
    const { $ref: _ref, ...annotations } = raw
    // 引用旁仅允许覆盖展示说明；约束覆盖的语义不能用浅合并代替。
    if (Object.keys(annotations).some(key => !['title', 'description'].includes(key))) return undefined
    resolved = { ...base, ...annotations }
  }
  const all = field(resolved, 'allOf')
  if (all !== undefined) {
    if (!Array.isArray(all) || all.length > 20) return undefined
    const { allOf: _all, ...rest } = resolved
    const properties: Record<string, unknown> = object(rest.properties) ? { ...rest.properties } : {}
    const required = new Set(Array.isArray(rest.required) ? rest.required : [])
    for (const branch of all) {
      const normalized = normalizeFormSchema(branch, schemas, [...seen, 'allOf'])
      if (!object(normalized) || normalized.additionalProperties === false || normalized.type !== 'object' || !object(normalized.properties)
        || Object.keys(normalized).some(key => !['type', 'properties', 'required', 'title', 'description', 'additionalProperties'].includes(key))) return undefined
      for (const [key, value] of Object.entries(normalized.properties)) {
        if (Object.hasOwn(properties, key) && JSON.stringify(properties[key]) !== JSON.stringify(value)) return undefined
        properties[key] = value
      }
      if (Array.isArray(normalized.required)) for (const key of normalized.required) required.add(key)
    }
    resolved = { ...rest, type: 'object', properties, required: [...required] }
  }
  if (object(resolved.properties)) {
    const properties: Record<string, unknown> = {}
    for (const [key, value] of Object.entries(resolved.properties)) {
      properties[key] = object(value) && (value.$ref !== undefined || value.allOf !== undefined)
        ? normalizeFormSchema(value, schemas, [...seen, key]) : value
      if (properties[key] === undefined) return undefined
    }
    resolved = { ...resolved, properties }
  }
  return resolved
}
