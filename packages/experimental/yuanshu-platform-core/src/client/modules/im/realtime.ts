/** 聊天实时推送：凭一次性票据连云端 WebSocket，任何推送帧都提示刷新；握手失败自动降级长轮询。 */

/** 推送连接的鸭子类型：只需事件订阅与关闭，测试用假实现替换浏览器 WebSocket。 */
export interface PushSocket {
  close(): void
  addEventListener(type: 'open' | 'message' | 'close' | 'error', listener: () => void): void
}

/** 创建推送连接的工厂；生产环境为浏览器 WebSocket 构造器。 */
export type PushSocketFactory = (url: string, protocols: readonly string[]) => PushSocket

/** 推送监听器依赖；ticket 每次握手现签，票据一次性且不复用。 */
export interface PushWatcherOptions {
  readonly signal: AbortSignal
  readonly ticket: () => Promise<{ readonly ticket: string }>
  readonly url: string
  readonly open: PushSocketFactory
  readonly onChange: () => void
  /** 连续握手失败达到阈值后调用一次，由兜底方（长轮询）接管。 */
  readonly onDown: () => void
  /** 降级期间重连成功后调用一次，兜底方让位。 */
  readonly onUp: () => void
}

/** 连续失败多少次后切换长轮询兜底。 */
export const PUSH_FAILURE_LIMIT = 3
/** 已建立过连接后断线的快速重连间隔。 */
export const PUSH_RETRY_DELAY_MS = 1_000
/** 降级长轮询后的探测间隔：推送恢复即切回。 */
export const PUSH_PROBE_DELAY_MS = 60_000

/** 推送握手子协议前缀，与后台约定一致：依次发送 im.v1 和一次性票据。 */
export const PUSH_PROTOCOL = 'im.v1'

/**
 * 由页面源推导推送地址：同源走宿主隧道路径；桌面端 dsh-app:// 源无法
 * 推导主机，按宿主固定端口约定回落，连接失败仍会降级长轮询。
 */
export function derivePushUrl(location: { protocol: string; host: string }): string {
  if (location.protocol === 'https:') return 'wss://' + location.host + '/yuanshu-api/api/v1/ws/im'
  if (location.protocol === 'http:') return 'ws://' + location.host + '/yuanshu-api/api/v1/ws/im'
  return 'ws://127.0.0.1:3080/yuanshu-api/api/v1/ws/im'
}

/**
 * 启动推送监听：每次握手现签票据，推送帧一律触发 onChange；
 * 连续失败达到阈值通知 onDown 降级，之后按探测间隔重试，成功即 onUp 切回。
 * @returns 停止监听的清理函数。
 */
export function startPushWatcher(options: PushWatcherOptions): () => void {
  const { signal, ticket, url, open, onChange, onDown, onUp } = options
  let socket: PushSocket | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  let stopped = false
  let failures = 0
  let degraded = false
  // 签票与建连间状态可变，统一走闭包判断避免控制流收窄误判。
  const gone = () => stopped || signal.aborted
  const clear = () => {
    socket?.close()
    socket = undefined
    if (timer !== undefined) {
      clearTimeout(timer)
      timer = undefined
    }
  }
  function degrade() {
    if (failures < PUSH_FAILURE_LIMIT || degraded) return
    degraded = true
    onDown()
  }
  function schedule(delay: number) {
    if (gone()) return
    timer = setTimeout(() => {
      timer = undefined
      void attempt()
    }, delay)
  }
  async function attempt() {
    if (gone()) return
    let ws: PushSocket
    try {
      const granted = await ticket()
      if (gone()) return
      // 票据一次性：签票与建连视为同一次握手，任一失败都计入连续失败。
      ws = open(url, [PUSH_PROTOCOL, granted.ticket])
    } catch {
      failures += 1
      degrade()
      schedule(degraded ? PUSH_PROBE_DELAY_MS : PUSH_RETRY_DELAY_MS)
      return
    }
    socket = ws
    ws.addEventListener('open', () => {
      if (gone() || socket !== ws) return
      failures = 0
      if (degraded) {
        degraded = false
        onUp()
      }
      onChange()
    })
    ws.addEventListener('message', () => {
      if (!gone() && socket === ws) onChange()
    })
    const drop = () => {
      if (socket !== ws) return
      socket = undefined
      if (gone()) return
      failures += 1
      degrade()
      schedule(degraded ? PUSH_PROBE_DELAY_MS : PUSH_RETRY_DELAY_MS)
    }
    ws.addEventListener('close', drop)
    ws.addEventListener('error', drop)
  }
  void attempt().catch(() => {})
  return () => {
    stopped = true
    clear()
  }
}
