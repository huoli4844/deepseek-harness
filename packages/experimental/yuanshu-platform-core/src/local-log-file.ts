/**
 * 宿主日志文件导出器：将所有插件经 ctx.logger 输出的日志追加写入本地 JSONL 文件，
 * 默认位于 $DSH_HOME/logs/host-YYYY-MM-DD.jsonl，每天一个文件。
 */
import { appendFile, lstat, mkdir, readdir, readFile, unlink } from 'node:fs/promises'
import { extname, join } from 'node:path'
import { inspect } from 'node:util'
import { Logger, type Context, type Exporter, type Formatter, type Message } from '@deepseek-ai/cordis'
import { dshHomePath } from '@deepseek-ai/dsh-home-paths'

/** 日志文件配置；false 关闭文件导出。 */
export type LocalLogFileConfig = false | {
  /** 日志目录；默认 $DSH_HOME/logs。 */
  dir?: string
  /** 每日日志文件名；默认 host.jsonl，在扩展名前插入 -YYYY-MM-DD。 */
  fileName?: string
  /** 保留的天数；0 表示不清理旧日志，默认 30。 */
  maxDays?: number
  /** 按日志来源覆盖输出阈值：0 错误、1 警告、2 信息、3 调试；default 作用于未列出的来源。 */
  levels?: Record<string, number>
}

/** 归一化后的日志文件参数。 */
export interface LocalLogSpec {
  readonly dir: string
  readonly fileName: string
  readonly maxDays: number
  readonly levels?: Record<string, number>
}

/** 客户端上报的一条日志记录。 */
export interface ClientLogEntry {
  readonly ts: string
  readonly level: 'error' | 'warn' | 'info' | 'debug'
  readonly name: string
  readonly message: string
}

/** 可查看的每日日志文件摘要。 */
export interface LocalLogFileInfo {
  readonly name: string
  readonly size: number
  readonly updatedAt: string
}

/** 每日日志文件的完整只读内容。 */
export interface LocalLogFileContent extends LocalLogFileInfo {
  readonly content: string
}

/** 每日日志文件超过设置页读取上限。 */
export class LocalLogFileTooLargeError extends Error {
  constructor(readonly maxBytes: number) {
    super(`日志文件超过 ${Math.round(maxBytes / 1024 / 1024)} MB`)
    this.name = 'LocalLogFileTooLargeError'
  }
}

/** 宿主写入句柄，供客户端日志路由追加同源页面日志并读取日志目录。 */
export interface LocalLogHandle {
  readonly directory: string
  readonly path: string
  appendClientLog(entries: readonly ClientLogEntry[]): void
  listFiles(): Promise<readonly LocalLogFileInfo[]>
  readFile(name: string): Promise<LocalLogFileContent | undefined>
}

const DEFAULT_LOG_DIR = 'logs'
const DEFAULT_FILE_NAME = 'host.jsonl'
const DEFAULT_MAX_DAYS = 30
/** 单条格式化文本上限，避免超大对象把一行日志写成数 MB。 */
const MAX_MESSAGE_LENGTH = 10_240
/** 设置页查看与上传日志的单个文件大小上限。 */
const MAX_LOG_FILE_BYTES = 20 * 1024 * 1024
const MAX_INSPECT_DEPTH = 4
const DAY_MS = 86_400_000

function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

/** 按本地日历把时间格式化为 YYYY-MM-DD，保证同一自然日的日志写入同一文件。 */
function localDay(date: Date): string {
  return `${String(date.getFullYear())}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
}

/** 根据配置的基础文件名生成指定日期的日志文件路径。 */
function dailyPath(dir: string, fileName: string, day: string): string {
  const extension = extname(fileName)
  const base = extension === '' ? fileName : fileName.slice(0, -extension.length)
  return join(dir, `${base}-${day}${extension}`)
}

/** 转义正则元字符，避免自定义文件名影响旧日志匹配。 */
function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/** 匹配本插件按天生成的日志文件名。 */
function dailyFilePattern(fileName: string): RegExp {
  const extension = extname(fileName)
  const base = extension === '' ? fileName : fileName.slice(0, -extension.length)
  return new RegExp(`^${escapeRegExp(base)}-(\\d{4}-\\d{2}-\\d{2})${escapeRegExp(extension)}$`, 'u')
}

/** 读取单个允许的每日日志文件元数据；缺失、目录或符号链接均不视为可读日志。 */
async function dailyFileStats(dir: string, name: string): Promise<{ readonly size: number; readonly updatedAt: string } | undefined> {
  const stats = await lstat(join(dir, name)).catch(() => undefined)
  if (stats?.isFile() !== true) return undefined
  return { size: stats.size, updatedAt: stats.mtime.toISOString() }
}

/**
 * 列出日志目录中本插件生成的每日日志文件，按日期倒序排列。
 * @param dir - 日志目录。
 * @param fileName - 每日日志文件的配置名。
 * @returns 可查看的日志文件摘要。
 */
export async function listLocalLogFiles(dir: string, fileName: string): Promise<readonly LocalLogFileInfo[]> {
  const pattern = dailyFilePattern(fileName)
  const names = await readdir(dir).catch(() => [])
  const files = await Promise.all(names.filter(name => pattern.test(name)).map(async (name) => {
    const stats = await dailyFileStats(dir, name)
    return stats === undefined ? undefined : { name, ...stats }
  }))
  return files
    .filter((file): file is LocalLogFileInfo => file !== undefined)
    .sort((left, right) => right.name.localeCompare(left.name))
}

/**
 * 读取一个允许的每日日志文件内容；拒绝其他文件名和超过上限的文件。
 * @param dir - 日志目录。
 * @param fileName - 每日日志文件的配置名。
 * @param name - 待读取的文件名，只能匹配本插件的每日日志命名。
 * @returns 日志内容；文件不存在或文件名不允许时返回 undefined。
 */
export async function readLocalLogFile(dir: string, fileName: string, name: string): Promise<LocalLogFileContent | undefined> {
  if (!dailyFilePattern(fileName).test(name)) return undefined
  const stats = await dailyFileStats(dir, name)
  if (stats === undefined) return undefined
  if (stats.size > MAX_LOG_FILE_BYTES) throw new LocalLogFileTooLargeError(MAX_LOG_FILE_BYTES)
  return { name, ...stats, content: await readFile(join(dir, name), 'utf8') }
}

/**
 * 解析日志文件配置，未指定的字段使用默认值。
 * @param config - 插件配置中的日志选项；加载器会以 schema 默认值填充为对象。
 * @returns 归一化参数；未配置或显式关闭时返回 undefined。
 */
export function resolveLocalLogConfig(config: LocalLogFileConfig | undefined): LocalLogSpec | undefined {
  if (config === false || config === undefined) return undefined
  return {
    dir: config.dir ?? dshHomePath(DEFAULT_LOG_DIR),
    fileName: config.fileName ?? DEFAULT_FILE_NAME,
    maxDays: config.maxDays ?? DEFAULT_MAX_DAYS,
    ...(config.levels === undefined ? {} : { levels: config.levels }),
  }
}

/** 安全序列化任意对象，处理循环引用、BigInt、函数和 Error。 */
function safeStringify(value: unknown): string {
  const seen = new WeakSet<object>()
  try {
    const text = JSON.stringify(value, (_key, item: unknown) => {
      if (typeof item === 'bigint') return item.toString()
      if (typeof item === 'function') return `[Function ${item.name || 'anonymous'}]`
      if (typeof item === 'symbol') return item.toString()
      if (typeof item === 'object' && item !== null) {
        if (seen.has(item)) return '[Circular]'
        seen.add(item)
        if (item instanceof Error) {
          return {
            name: item.name,
            message: item.message,
            stack: item.stack,
            ...(item.cause === undefined ? {} : { cause: item.cause }),
          }
        }
      }
      return item
    })
    return text
  } catch {
    return inspect(value, { depth: MAX_INSPECT_DEPTH, breakLength: Infinity, compact: true })
  }
}

const safeFormatter: Formatter = value => safeStringify(value)

/** 供 Logger.format 使用的无颜色导出器视图。 */
const formatTarget: Exporter = {
  colors: false,
  maxLength: MAX_MESSAGE_LENGTH,
  formatters: { o: safeFormatter, O: safeFormatter },
  export: () => {},
}

/** 格式化单条日志文本；格式化失败时退回参数序列化。 */
function formatMessage(message: Message): string {
  try {
    return Logger.format(formatTarget, message)
  } catch {
    return safeStringify(message.args)
  }
}

/** 写入文件的日志记录字段。 */
interface LogRecord {
  readonly ts: string
  readonly level: string
  readonly name: string
  readonly pid?: number
  readonly source: 'host' | 'client'
  readonly message: string
}

function toRecord(message: Message): LogRecord {
  return {
    ts: new Date(message.ts).toISOString(),
    level: message.type,
    name: message.name,
    pid: process.pid,
    source: 'host',
    message: formatMessage(message),
  }
}

function clientRecord(entry: ClientLogEntry): LogRecord {
  return {
    ts: entry.ts,
    level: entry.level,
    name: entry.name,
    source: 'client',
    message: entry.message,
  }
}

/** 按自然日分文件、串行追加写入的日志写入器；首次写入失败后停用，避免递归报错。 */
class FileLogWriter {
  private queue: Promise<void> = Promise.resolve()
  private disabled = false
  private cleanedDay: string | undefined

  constructor(
    private readonly dir: string,
    private readonly fileName: string,
    private readonly maxDays: number,
  ) {}

  append(messages: readonly Message[]): void {
    this.appendRecords(messages.map(toRecord))
  }

  appendRecords(records: readonly LogRecord[]): void {
    if (this.disabled || records.length === 0) return
    for (const group of groupByDay(records)) {
      const payload = group.records.map(record => `${JSON.stringify(record)}\n`).join('')
      this.queue = this.queue.then(() => this.write(group.day, payload)).catch(() => {
        this.disabled = true
      })
    }
  }

  flush(): Promise<void> {
    return this.queue
  }

  private async write(day: string, payload: string): Promise<void> {
    await mkdir(this.dir, { recursive: true, mode: 0o700 })
    if (this.cleanedDay !== day) {
      this.cleanedDay = day
      await this.prune().catch(() => undefined)
    }
    await appendFile(dailyPath(this.dir, this.fileName, day), payload, { encoding: 'utf8', mode: 0o600 })
  }

  /** 清理超过保留天数的旧日志，只匹配本插件的每日文件名。 */
  private async prune(): Promise<void> {
    if (this.maxDays <= 0) return
    const cutoff = localDay(new Date(Date.now() - this.maxDays * DAY_MS))
    const pattern = dailyFilePattern(this.fileName)
    for (const name of await readdir(this.dir)) {
      const match = pattern.exec(name)
      const day = match?.[1]
      if (day === undefined || day >= cutoff) continue
      await unlink(join(this.dir, name)).catch(() => undefined)
    }
  }
}

interface DayGroup {
  readonly day: string
  readonly records: LogRecord[]
}

/** 把连续同一自然日的记录分到一组，减少跨天写入时的文件切换。 */
function groupByDay(records: readonly LogRecord[]): DayGroup[] {
  const groups: DayGroup[] = []
  for (const record of records) {
    const day = localDay(new Date(record.ts))
    const last = groups[groups.length - 1]
    if (last !== undefined && last.day === day) last.records.push(record)
    else groups.push({ day, records: [record] })
  }
  return groups
}

/**
 * 安装宿主日志文件导出器，插件通过 ctx.logger 输出的日志会自动写入文件。
 * @param ctx - 宿主插件上下文；导出器与清理钩子随该上下文释放。
 * @param config - 日志文件配置；false 关闭文件导出。
 * @returns 供客户端日志路由复用的写入句柄；未启用时返回 undefined。
 */
export function installLocalLogFile(ctx: Context, config: LocalLogFileConfig | undefined): LocalLogHandle | undefined {
  const spec = resolveLocalLogConfig(config)
  if (spec === undefined) return undefined
  const pattern = dailyPath(spec.dir, spec.fileName, 'YYYY-MM-DD')
  const writer = new FileLogWriter(spec.dir, spec.fileName, spec.maxDays)
  // 安装前已产生的启动日志仍在 logger 内存缓冲里，一并落盘避免丢失更早插件的输出。
  const buffered = [...ctx.logger.buffer]
  ctx.logger.exporter({
    colors: false,
    ...(spec.levels === undefined ? {} : { levels: spec.levels }),
    export: (message) => { writer.append([message]) },
  })
  writer.append(buffered)
  ctx.effect(() => () => writer.flush(), 'yuanshu: flush host log file')
  ctx.logger.info('元枢宿主日志：%s', pattern)
  return {
    directory: spec.dir,
    path: pattern,
    appendClientLog: (entries) => { writer.appendRecords(entries.map(clientRecord)) },
    listFiles: () => listLocalLogFiles(spec.dir, spec.fileName),
    readFile: name => readLocalLogFile(spec.dir, spec.fileName, name),
  }
}
