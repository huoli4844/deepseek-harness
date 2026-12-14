/** 航宇同源数据响应处理：先判断 HTTP 状态，再解析 JSON，不依赖展示组件。 */

/** 将认证、服务与空响应错误转换为用户可理解的查询失败。 */
export async function readDataResponse(response: Response, label: string): Promise<unknown> {
  if (!response.ok) {
    if (response.status === 401 || response.status === 403) throw new Error('登录状态已失效，请重新登录后重试。')
    if (response.status === 404) throw new Error(`${label}不存在或不属于当前演示数据集。`)
    if (response.status === 502) throw new Error('航宇数据服务返回异常，请检查接口响应后重试。')
    if (response.status === 503 || response.status === 504) {
      throw new Error('航宇本地数据服务暂不可用，请检查服务状态后重试。')
    }
    throw new Error(`${label}加载失败（${response.status}）。`)
  }
  try {
    const payload: unknown = await response.json()
    return payload
  } catch {
    throw new Error(`${label}返回的内容无法解析，请检查数据服务。`)
  }
}

/** 从宿主同源接口取数，连接失败与用户取消分开处理。 */
export async function loadData(url: string, label: string, signal?: AbortSignal): Promise<unknown> {
  let response: Response
  try {
    response = await fetch(url, signal ? { signal } : {})
  } catch (error) {
    if (signal?.aborted) throw error
    throw new Error('航宇本地数据服务连接失败，请检查服务状态后重试。')
  }
  return readDataResponse(response, label)
}
