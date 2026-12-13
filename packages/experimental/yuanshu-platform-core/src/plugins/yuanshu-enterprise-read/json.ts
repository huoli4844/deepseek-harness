/** 精确 JSON 读取：保留超安全整数及小数的原始十进制文本；不访问网络或执行代码。 */
/** 保留金额和大主键精度，小范围整型元数据仍为数字。 */
export function parseEnterpriseJson(text: string): unknown {
  let transformed = '', quoted = false, escaped = false
  for (let index = 0; index < text.length;) {
    const char = text[index] ?? ''
    if (quoted) {
      transformed += char; index++
      if (escaped) escaped = false
      else if (char === '\\') escaped = true
      else if (char === '"') quoted = false
      continue
    }
    if (char === '"') { quoted = true; transformed += char; index++; continue }
    if (char === '-' || /\d/u.test(char)) {
      const token = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/u.exec(text.slice(index))?.[0]
      if (!token) throw new Error('企业读取响应数字格式无效')
      const exactText = /[.eE]/u.test(token) || !Number.isSafeInteger(Number(token))
      transformed += exactText ? JSON.stringify(token) : token
      index += token.length
    } else { transformed += char; index++ }
  }
  const value: unknown = JSON.parse(transformed)
  return value
}
