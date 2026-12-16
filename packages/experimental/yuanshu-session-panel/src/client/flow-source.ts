/** 流程索引开关数据层：读取与切换宿主全局开关；不携带会话数据或业务凭据。 */

function authHeaders(): Record<string, string> {
  const token = localStorage.getItem('workbench-client-token')
  return token === null || token === '' ? {} : { authorization: `Bearer ${token}` }
}

function parseEnabled(body: unknown): boolean | undefined {
  if (typeof body !== 'object' || body === null || !('enabled' in body)) return undefined
  const enabled = body.enabled
  return typeof enabled === 'boolean' ? enabled : undefined
}

/** 读取本机全局流程索引开关；未登录或请求失败返回 undefined，由容器保持现状。 */
export async function readFlowFilesToggle(): Promise<boolean | undefined> {
  try {
    const response = await fetch('/yuanshu-hangyu/flow-files-toggle', { headers: authHeaders() })
    if (!response.ok) return undefined
    return parseEnabled(await response.json())
  } catch {
    // 网络或服务暂不可用时按未知处理，按钮保持当前显示状态。
    return undefined
  }
}

/** 切换本机全局流程索引开关，返回宿主确认后的状态；失败返回 undefined。 */
export async function writeFlowFilesToggle(enabled: boolean): Promise<boolean | undefined> {
  try {
    const response = await fetch('/yuanshu-hangyu/flow-files-toggle', {
      method: 'POST', headers: { ...authHeaders(), 'content-type': 'application/json' },
      body: JSON.stringify({ enabled }),
    })
    if (!response.ok) return undefined
    return parseEnabled(await response.json())
  } catch {
    // 切换请求失败时返回未知，容器回退界面状态，不误报已开启。
    return undefined
  }
}
