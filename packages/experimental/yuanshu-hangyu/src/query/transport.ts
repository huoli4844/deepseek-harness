/** 航宇查询唯一网络入口；固定本机目标，拒绝跳转，按字节限制完整响应。 */
const ORIGIN = 'http://127.0.0.1:8765'

/** 读取本机 JSON；失败时只返回可供员工处理的诊断，不泄露数据库细节。 */
export async function readHangyuJson(path: string, signal: AbortSignal, request: typeof fetch = fetch): Promise<unknown> {
  if (path !== '/openapi.json' && !path.startsWith('/api/v1/hangyu/')) throw new Error('未登记的航宇查询路径')
  let response: Response
  try {
    response = await request(new URL(path, ORIGIN), { method: 'GET', redirect: 'error',
      headers: { accept: 'application/json' }, signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]) })
  } catch {
    if (signal.aborted) throw new Error('航宇查询已取消')
    throw new Error('航宇本机服务连接失败，请技术人员检查 hangyu-backend 服务')
  }
  if (!response.ok) {
    await response.body?.cancel()
    if (response.status === 404) throw new Error('未找到对应航宇记录或接口，请重新检索接口')
    if (response.status === 422) throw new Error('航宇接口拒绝了查询参数，请按最新接口定义修正')
    throw new Error(`航宇后台查询失败（HTTP ${response.status}），请后台服务开发人员检查接口`)
  }
  if (!response.headers.get('content-type')?.includes('application/json')) throw new Error('航宇接口未返回 JSON，请后台服务开发人员检查接口')
  const reader = response.body?.getReader()
  if (!reader) throw new Error('航宇接口返回为空')
  let bytes = 0
  let text = ''
  const decoder = new TextDecoder()
  try {
    while (true) {
      const chunk = await reader.read()
      if (chunk.done) break
      bytes += chunk.value.byteLength
      if (bytes > 2_000_000) throw new Error('航宇接口响应过大，请缩小查询条件')
      text += decoder.decode(chunk.value, { stream: true })
    }
    text += decoder.decode()
    const payload: unknown = JSON.parse(text)
    return payload
  } catch (error) {
    await reader.cancel().catch(() => {})
    if (error instanceof SyntaxError) throw new Error('航宇接口 JSON 无法解析，请后台服务开发人员检查接口')
    throw error
  } finally { reader.releaseLock() }
}
