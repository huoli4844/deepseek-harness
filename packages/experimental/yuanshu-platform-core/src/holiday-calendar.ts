/** 法定节假日数据：宿主侧代理公开接口，并将各年数据保存在用户本地 SQLite 文件中。 */
import { chmodSync, mkdirSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'

/** 一年的放假日期与调休补班日期。 */
export interface HolidayYear {
  readonly year: number
  /** 法定放假日期（YYYY-MM-DD）。 */
  readonly rests: readonly string[]
  /** 调休补班日期（YYYY-MM-DD），按工作日处理。 */
  readonly workdays: readonly string[]
  /** 数据来源。 */
  readonly source: 'database' | 'live'
}

/** 宿主日志的最小接口，便于隔离具体日志实现。 */
interface HolidayLogger { warn(message: string, detail?: unknown): void }

const ENDPOINT = 'https://timor.tech/api/holiday/year'

/** 持久化各年节假日；仅在数据库未命中时访问公开接口。 */
export class HolidayCalendarStore {
  private readonly db: DatabaseSync
  private readonly inflight = new Map<number, Promise<HolidayYear>>()

  /** 打开宿主用户目录中的节假日数据库，测试可传入内存数据库。
   * @param path - SQLite 文件路径，`:memory:` 表示进程内测试库。
   */
  constructor(path = join(process.env.DSH_HOME ?? join(homedir(), '.dsh'), 'yuanshu-workbench', 'holidays.sqlite')) {
    if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true, mode: 0o700 })
    this.db = new DatabaseSync(path)
    try {
      this.db.exec('PRAGMA busy_timeout=3000')
      if (path !== ':memory:') chmodSync(path, 0o600)
      const version = this.db.prepare('PRAGMA user_version').get()?.user_version
      if (version !== 0 && version !== 1) throw new Error('本地节假日库版本不受当前工作台支持')
      this.db.exec(`
        CREATE TABLE IF NOT EXISTS holiday_years (
          year INTEGER PRIMARY KEY,
          rests_json TEXT NOT NULL CHECK(json_valid(rests_json)),
          workdays_json TEXT NOT NULL CHECK(json_valid(workdays_json)),
          fetched_at INTEGER NOT NULL
        );
        PRAGMA user_version=1;
      `)
    } catch (error) {
      this.db.close()
      throw error
    }
  }

  /** 读取本地年度记录；不存在时请求公网并事务保存成功结果。
   * @param year - 要读取的年份。
   * @param logger - 记录公网或持久化失败的宿主日志器。
   * @returns 年度节假日数据及其来源。
   */
  async load(year: number, logger: HolidayLogger): Promise<HolidayYear> {
    const cached = this.read(year)
    if (cached !== undefined) return cached
    const pending = this.inflight.get(year)
    if (pending !== undefined) return pending
    const task = this.fetchAndSave(year, logger).finally(() => { this.inflight.delete(year) })
    this.inflight.set(year, task)
    return task
  }

  private async fetchAndSave(year: number, logger: HolidayLogger): Promise<HolidayYear> {
    try {
      const data = await fetchYear(year)
      this.db.prepare('INSERT OR REPLACE INTO holiday_years VALUES(?,?,?,?)')
        .run(year, JSON.stringify(data.rests), JSON.stringify(data.workdays), Date.now())
      return { year, ...data, source: 'live' }
    } catch (error) {
      logger.warn('节假日数据获取或保存失败', { year, reason: error instanceof Error ? error.message : String(error) })
      throw error
    }
  }

  private read(year: number): HolidayYear | undefined {
    const row = this.db.prepare('SELECT rests_json, workdays_json FROM holiday_years WHERE year=?').get(year)
    if (row === undefined) return undefined
    const rests: unknown = JSON.parse(String(row.rests_json))
    const workdays: unknown = JSON.parse(String(row.workdays_json))
    if (!Array.isArray(rests) || !rests.every(value => typeof value === 'string')
      || !Array.isArray(workdays) || !workdays.every(value => typeof value === 'string')) {
      throw new Error(`本地 ${year} 年节假日记录无效`)
    }
    return { year, rests, workdays, source: 'database' }
  }

  /** 插件卸载时关闭本地数据库连接。 */
  close(): void { this.db.close() }
}

function field(value: unknown, key: string): unknown {
  if (typeof value !== 'object' || value === null || !Object.hasOwn(value, key)) return undefined
  return (value as Record<string, unknown>)[key]
}

/** 请求公开接口并解析出放假与补班日期。 */
async function fetchYear(year: number): Promise<{ rests: string[]; workdays: string[] }> {
  const response = await fetch(`${ENDPOINT}/${year}`, {
    headers: {
      accept: 'application/json',
      // 该站点会拒绝缺少浏览器标识的请求（实测无 UA 返回 403）。
      'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
      referer: 'https://timor.tech/',
    },
    signal: AbortSignal.timeout(10_000), redirect: 'error',
  })
  if (!response.ok) throw new Error(`holiday endpoint status ${response.status}`)
  const payload: unknown = await response.json()
  const holiday = field(payload, 'holiday')
  if (field(payload, 'code') !== 0 || typeof holiday !== 'object' || holiday === null) throw new Error('holiday payload invalid')
  const rests = new Set<string>()
  const workdays = new Set<string>()
  for (const entry of Object.values(holiday as Record<string, unknown>)) {
    const date = field(entry, 'date')
    const off = field(entry, 'holiday')
    if (typeof date !== 'string' || !date.startsWith(`${year}-`) || typeof off !== 'boolean') continue
    if (off) rests.add(date)
    else workdays.add(date)
  }
  if (rests.size === 0) throw new Error('holiday payload empty')
  return { rests: [...rests].sort(), workdays: [...workdays].sort() }
}
