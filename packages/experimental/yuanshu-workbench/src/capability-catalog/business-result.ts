/** MCP 企业读取结果解包：区分协议、工具、业务包装与HTTP，不访问网络或执行动作。 */
import { field } from '../business-forms/model.ts'
import { parseEnterpriseJson } from '../plugins/yuanshu-enterprise-read/json.ts'
/** 兼容原投影和新版 BusinessResult；失败、超限和未知结果不可当作业务数据。 */
export function mcpBusinessData(result: unknown): unknown {
  if (field(result, 'isError') === true || field(result, 'error')) throw new Error('MCP读取失败')
  let payload = field(result, 'structuredContent')
  if (payload === undefined) {
    const content = field(result, 'content')
    if (!Array.isArray(content)) throw new Error('MCP响应缺少业务结果')
    const texts = content.filter(item => field(item, 'type') === 'text').map(item => field(item, 'text'))
    if (texts.length !== 1 || typeof texts[0] !== 'string') throw new Error('MCP响应不是完整业务JSON')
    payload = parseEnterpriseJson(texts[0])
  }
  const outcome = field(payload, 'outcome')
  if (outcome !== undefined) {
    const data = field(payload, 'data'), status = field(data, 'status'), body = field(data, 'body')
    if (outcome !== 'returned' || field(data, 'response_state') === 'response_too_large'
      || typeof status !== 'number' || status < 200 || status >= 300 || field(body, 'code') !== 200) {
      throw new Error('MCP业务读取未成功或结果不完整')
    }
    return field(body, 'data')
  }
  if (field(payload, 'code') !== undefined && field(payload, 'code') !== 200) throw new Error('MCP投影读取失败')
  return field(payload, 'data')
}
