/**
 * 总经理工作台数据解析公共校验函数。
 *
 * 只做类型收窄与数值校验，不包含业务映射或展示文案。
 */

/** 宽松读取非空对象，不信任外部响应结构。 */
export function record(value: unknown): Record<string, unknown> | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined
}

/** 读取非空字符串并裁剪首尾空白。 */
export function text(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined
}

/** 读取有限数字。 */
export function finiteNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined
}

/** 读取非负整数计数。 */
export function nonNegativeInteger(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : undefined
}

/**
 * 按字段名读取可选数字。
 * @param row - 已收窄的对象。
 * @param key - 字段名。
 * @param integer - 是否要求非负整数。
 * @returns 合法数值，或 undefined。
 */
export function optionalNumber(row: Record<string, unknown>, key: string, integer = false): number | undefined {
  return integer ? nonNegativeInteger(row[key]) : finiteNumber(row[key])
}
