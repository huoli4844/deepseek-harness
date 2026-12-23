/** 客户端日志转发：把浏览器插件经 ctx.logger 输出的日志批量写入宿主日志文件。 */
import { Logger, type Context, type Exporter, type Formatter, type Message } from '@deepseek-ai/cordis'

const CLIENT_LOG_PATH = '/yuanshu-workbench/logs/client'
const MAX_BATCH = 50
const MAX_QUEUE = 500
const FLUSH_INTERVAL_MS = 2000
const MAX_MESSAGE_LENGTH = 10_000

interface ClientLogRecord {
  readonly ts: string
  readonly level: string
  readonly name: string
  readonly message: string
}

function serialize(value: unknown): string {
  if (typeof value === 'string') return value
  if (value instanceof Error) return value.stack ?? `${value.name}: ${value.message}`
  try {
    return JSON.stringify(value)
  } catch {
    return String(value)
  }
}

const serializeFormatter: Formatter = value => serialize(value)

const formatTarget: Exporter = {
  colors: false,
  maxLength: MAX_MESSAGE_LENGTH,
  formatters: { o: serializeFormatter, O: serializeFormatter },
  export: () => {},
}

function formatMessage(message: Message): string {
  try {
    return Logger.format(formatTarget, message)
  } catch {
    return message.args.map(serialize).join(' ')
  }
}

function toRecord(message: Message): ClientLogRecord {
  return {
    ts: new Date(message.ts).toISOString(),
    level: message.type,
    name: message.name,
    message: formatMessage(message),
  }
}

/**
 * 安装客户端日志转发器：捕获本页的 ctx.logger 输出与未处理异常，批量提交给宿主写入日志文件。
 * @param ctx - 客户端插件上下文；页面卸载或插件释放时停止监听并发出剩余日志。
 */
export function installClientLogForward(ctx: Context): void {
  if (typeof fetch !== 'function' || typeof window === 'undefined') return
  let disposed = false
  let stopped = false
  let timer: ReturnType<typeof setTimeout> | undefined
  const queue: ClientLogRecord[] = []

  function send(batch: readonly ClientLogRecord[]): void {
    if (batch.length === 0) return
    void fetch(CLIENT_LOG_PATH, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ records: batch }),
      keepalive: true,
    }).then((response) => {
      if (response.status === 404) stopped = true
    }, () => undefined)
  }

  function schedule(): void {
    if (timer === undefined) {
      timer = setTimeout(() => { timer = undefined; flush() }, FLUSH_INTERVAL_MS)
    }
  }

  function flush(): void {
    if (timer !== undefined) {
      clearTimeout(timer)
      timer = undefined
    }
    if (queue.length === 0) return
    send(queue.splice(0, MAX_BATCH))
    if (queue.length > 0) schedule()
  }

  function enqueue(record: ClientLogRecord): void {
    if (disposed || stopped) return
    queue.push(record)
    if (queue.length > MAX_QUEUE) queue.splice(0, queue.length - MAX_QUEUE)
    if (queue.length >= MAX_BATCH) flush()
    else schedule()
  }

  const buffered = [...ctx.logger.buffer].map(toRecord)
  ctx.logger.exporter({ colors: false, export: (message) => { enqueue(toRecord(message)) } })
  for (const record of buffered) enqueue(record)

  const logger = ctx.logger('yuanshu-client')
  const onError = (event: ErrorEvent): void => {
    logger.error('window error: %s', event.message || 'unknown')
  }
  const onRejection = (event: PromiseRejectionEvent): void => {
    const reason: unknown = event.reason
    logger.error('unhandled rejection: %s', reason instanceof Error ? reason.stack ?? reason.message : serialize(reason))
  }
  const onPageHide = (): void => { flush() }
  const onVisibility = (): void => { if (document.visibilityState === 'hidden') flush() }
  window.addEventListener('error', onError)
  window.addEventListener('unhandledrejection', onRejection)
  window.addEventListener('pagehide', onPageHide)
  document.addEventListener('visibilitychange', onVisibility)
  ctx.effect(() => () => {
    disposed = true
    window.removeEventListener('error', onError)
    window.removeEventListener('unhandledrejection', onRejection)
    window.removeEventListener('pagehide', onPageHide)
    document.removeEventListener('visibilitychange', onVisibility)
    flush()
  }, 'yuanshu: client log forward')
}
