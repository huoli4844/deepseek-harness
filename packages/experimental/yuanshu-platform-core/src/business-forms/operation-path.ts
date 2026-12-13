/** 正式动作路径绑定；只编码声明的路径参数，禁止 URL、路径穿越和租户凭据覆盖。 */
import { field } from './model.ts'

interface PathParameter { readonly name: string; readonly in: string; readonly type: string }

/** 验证并冻结当前动作所需的路径值；未知参数不允许绕过模板。 */
export function parsePathValues(path: string, params: readonly PathParameter[], raw: unknown): Readonly<Record<string, string>> {
  const names = [...path.matchAll(/\{([\w-]+)\}/gu)].map(match => match[1] ?? '')
  if (raw !== undefined && (!raw || typeof raw !== 'object' || Array.isArray(raw)
    || Object.keys(raw).some(key => !names.includes(key)))) throw new Error('Invalid path parameters')
  return Object.fromEntries(names.map((name) => {
    const param = params.find(param => param.in === 'path' && param.name === name)
    const value = field(raw, name)
    if (!param || !['string', 'number'].includes(typeof value)) throw new Error(`Missing path parameter: ${name}`)
    const text = String(value)
    if (!text || text.length > 256 || /[\p{Cc}/\\?#]/u.test(text) || text === '.' || text === '..') throw new Error(`Invalid path parameter: ${name}`)
    if (param.type === 'integer' && !/^-?\d+$/u.test(text)) throw new Error(`Invalid integer path parameter: ${name}`)
    return [name, text]
  }))
}
/** 绑定后的地址必须仍是同源 API 路径；未绑定的参数直接拒绝。 */
export function bindOperationPath(path: string, values: Readonly<Record<string, string>>): string {
  if (!path.startsWith('/api/v1/') || path.includes('?') || path.includes('#')) throw new Error('Invalid operation path')
  return path.replace(/\{([\w-]+)\}/gu, (_match, name: string) => {
    const value = values[name]
    if (value === undefined) throw new Error(`Missing path parameter: ${name}`)
    return encodeURIComponent(value)
  })
}
