/** 读取宿主飞书连接器的安全展示投影，不调用登录、退出或业务接口。 */
import type {} from '@deepseek-ai/dsh-client-ui-connector-account'
import type { Context } from '@deepseek-ai/cordis'

/** 只将授权状态与已脱敏的显示文字提供给数据同步窗口。 */
export interface FeishuAccountStatus {
  readonly state: string
  readonly status: string
  readonly detail: string | null
}

/** 从连接器提供的本地化展示文本中选取中文，不读取凭据。 */
function label(value: unknown): string | null {
  if (typeof value === 'string') return value
  if (!value || typeof value !== 'object') return null
  for (const key of ['zh', 'zh-CN', 'en']) {
    const text: unknown = Reflect.get(value, key)
    if (typeof text === 'string') return text
  }
  return null
}

/** 只取连接器的展示字段，不透传认证链接、操作参数或其他连接器的账号。 */
export function feishuAccountView(
  display: { readonly phase: string; readonly status: unknown; readonly detail?: unknown } | undefined,
): FeishuAccountStatus {
  return display ? { state: display.phase, status: label(display.status) ?? '账号状态待确认', detail: label(display.detail) }
    : { state: 'not-loaded', status: '未加载飞书插件', detail: null }
}

/** 按需订阅标准连接器账号投影，未加载与未授权分别显示。 */
export function feishuAccountReader(ctx: Context): () => FeishuAccountStatus {
  let current: FeishuAccountStatus = { state: 'not-loaded', status: '未加载飞书插件', detail: null }
  let started = false
  return () => {
    if (!started) {
      started = true
      ctx.inject(['connectorAccounts'], (scope) => {
        const controller = new AbortController()
        scope.effect(() => () => {
          controller.abort()
          current = { state: 'not-loaded', status: '未加载飞书插件', detail: null }
        })
        void (async () => {
          for await (const snapshot of scope.connectorAccounts.watch(controller.signal)) {
            const entry = snapshot.accounts.find(item => item.packageName === '@deepseek-ai/dsh-feishu')
            current = feishuAccountView(entry?.display)
          }
        })().catch(() => { if (!controller.signal.aborted) current = { state: 'unavailable', status: '账号状态读取失败', detail: null } })
      })
    }
    return current
  }
}
