/** 航宇查询唯一网络入口；固定本机目标，拒绝跳转，按字节限制完整响应。 */
import { localized, type HostLanguage } from '../locale.ts'

const ORIGIN = 'http://127.0.0.1:8765'

/**
 * 读取本机 JSON；失败时只返回可供员工处理的诊断，不泄露数据库细节。
 * @param path - 已登记的航宇接口路径。
 * @param signal - 本次查询的取消信号。
 * @param request - 可注入的 fetch 实现，默认全局 fetch。
 * @param language - 当前 Host 文案语言，默认中文。
 * @returns 解析后的 JSON 数据。
 */
export async function readHangyuJson(
  path: string,
  signal: AbortSignal,
  request: typeof fetch = fetch,
  language: HostLanguage = 'zh',
): Promise<unknown> {
  if (path !== '/openapi.json' && !path.startsWith('/api/v1/hangyu/')) {
    throw new Error(localized(language, '未登记的航宇查询路径', 'Unregistered Hangyu query path'))
  }
  let response: Response
  try {
    response = await request(new URL(path, ORIGIN), { method: 'GET', redirect: 'error',
      headers: { accept: 'application/json' }, signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]) })
  } catch {
    if (signal.aborted) throw new Error(localized(language, '航宇查询已取消', 'Hangyu query was cancelled'))
    throw new Error(localized(language, '航宇本机服务连接失败，请技术人员检查 hangyu-backend 服务',
      'Failed to connect to the local Hangyu service; ask an engineer to check the hangyu-backend service'))
  }
  if (!response.ok) {
    await response.body?.cancel()
    if (response.status === 404) {
      throw new Error(localized(language, '未找到对应航宇记录或接口，请重新检索接口',
        'No matching Hangyu record or API was found; search for the API again'))
    }
    if (response.status === 422) {
      throw new Error(localized(language, '航宇接口拒绝了查询参数，请按最新接口定义修正',
        'Hangyu API rejected the query parameters; correct them according to the latest API definition'))
    }
    throw new Error(localized(language, `航宇后台查询失败（HTTP ${response.status}），请后台服务开发人员检查接口`,
      `Hangyu backend query failed (HTTP ${response.status}); ask the backend service developer to check the API`))
  }
  if (!response.headers.get('content-type')?.includes('application/json')) {
    throw new Error(localized(language, '航宇接口未返回 JSON，请后台服务开发人员检查接口',
      'Hangyu API did not return JSON; ask the backend service developer to check the API'))
  }
  const reader = response.body?.getReader()
  if (!reader) throw new Error(localized(language, '航宇接口返回为空', 'Hangyu API returned an empty response'))
  let bytes = 0
  let text = ''
  const decoder = new TextDecoder()
  try {
    while (true) {
      const chunk = await reader.read()
      if (chunk.done) break
      bytes += chunk.value.byteLength
      if (bytes > 2_000_000) {
        throw new Error(localized(language, '航宇接口响应过大，请缩小查询条件',
          'Hangyu API response is too large; narrow the query conditions'))
      }
      text += decoder.decode(chunk.value, { stream: true })
    }
    text += decoder.decode()
    const payload: unknown = JSON.parse(text)
    return payload
  } catch (error) {
    await reader.cancel().catch(() => {})
    if (error instanceof SyntaxError) {
      throw new Error(localized(language, '航宇接口 JSON 无法解析，请后台服务开发人员检查接口',
        'Hangyu API JSON cannot be parsed; ask the backend service developer to check the API'))
    }
    throw error
  } finally { reader.releaseLock() }
}
