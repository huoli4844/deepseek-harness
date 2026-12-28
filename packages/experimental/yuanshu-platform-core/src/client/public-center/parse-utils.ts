/**
 * 公共中心数据解析公共校验函数。
 *
 * 只做类型收窄与数值校验，不包含业务映射、展示文案或网络请求。
 */

/**
 * 宽松读取非空对象，不信任外部响应结构。
 * @param value - 待收窄的未知值。
 * @returns 非数组对象或 undefined。
 */
export function record(value: unknown): Record<string, unknown> | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined
}

/**
 * 读取非空字符串并裁剪首尾空白。
 * @param value - 待收窄的未知值。
 * @returns 非空字符串或 undefined。
 */
export function text(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined
}

/**
 * 读取有限数字。
 * @param value - 待收窄的未知值。
 * @returns 有限数字或 undefined。
 */
export function finiteNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined
}

/**
 * 读取非负整数计数。
 * @param value - 待收窄的未知值。
 * @returns 非负安全整数或 undefined。
 */
export function nonNegativeInteger(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : undefined
}

/**
 * 读取正整数标识。
 * @param value - 待收窄的未知值。
 * @returns 正安全整数或 undefined。
 */
export function positiveInteger(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value : undefined
}

/**
 * 读取响应外层 `data` 字段；响应直接返回对象或数组时原样返回。
 * @param body - 已解析的 JSON 响应体。
 * @returns 响应业务数据或 undefined。
 */
export function responseData(body: unknown): unknown {
  const root = record(body)
  return root !== undefined && Object.hasOwn(root, 'data') ? root.data : body
}

/**
 * 解析角色名称列表；兼容字符串条目与按候选键读取的对象条目。
 * @param value - 原始角色数组。
 * @param keys - 对象条目中依次尝试读取名称的字段。
 * @returns 解析出的非空角色名称列表。
 */
export function parseRoleNameList(value: unknown, keys: readonly string[]): readonly string[] {
  if (!Array.isArray(value)) return []
  const names: string[] = []
  for (const entry of value) {
    if (typeof entry === 'string') {
      const name = text(entry)
      if (name !== undefined) names.push(name)
      continue
    }
    const row = record(entry)
    if (row === undefined) continue
    for (const key of keys) {
      const name = text(row[key])
      if (name !== undefined) {
        names.push(name)
        break
      }
    }
  }
  return names
}
