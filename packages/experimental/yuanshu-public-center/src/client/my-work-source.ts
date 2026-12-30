/**
 * 我的工作数据层：通过宿主同源代理读取岗位档案、每日简报、决策队列、工作台投影与日报周报。
 *
 * 本模块是唯一知道接口路径、鉴权头与 localStorage 的位置，不依赖 React，
 * 不包含展示文案；各来源并行读取并独立降级，不补零、不伪造数据。
 */
import type { LoadResult } from './model.ts'
import type {
  MyWorkSnapshot,
  MyWorkSource,
  RawDailyReportSnapshot,
  RawDecisionQueue,
  RawMyWorkBriefing,
  RawWeeklyReportSnapshot,
  RawWorkbenchHome,
} from './my-work-model.ts'
import {
  parseBriefing,
  parseDecisionQueue,
  parseMyWorkProfile,
  parseProjectTotal,
  parseWorkbenchHome,
} from './my-work-parse.ts'
import { parseDailyCalendar, parseDailyReport, parseWeeklyReport } from './my-work-report-parse.ts'
import { isAuthCurrent, readAuth, readSource, resolveSourceDeps, type SourceOptions } from './source-shared.ts'

/** 我的工作数据层选项，可注入当天日期、工作台授权范围用于接口路径与测试。 */
export interface MyWorkSourceOptions extends SourceOptions {
  readonly today?: (() => string) | undefined
  /** 是否读取经营工作台投影（简报、决策队列、工作台首页与里程碑）；未提供时读取。 */
  readonly executiveWorkbench?: boolean | undefined
  /** 是否读取可访问项目数量；未提供时读取。 */
  readonly projectTotal?: boolean | undefined
}

/** 未启用对应工作台时返回权限受限结果，不发起后台请求。 */
function deniedWorkbench<T>(): Promise<LoadResult<T>> {
  return Promise.resolve({ state: 'denied' })
}

/** 宿主同源只读代理路径；工作台投影统一使用 REST 接口，不依赖未发布的 MCP 工具。 */
const ROUTES = {
  profile: '/yuanshu-workbench/identity/profile',
  briefing: '/yuanshu-workbench/workbench/briefing',
  decisions: '/yuanshu-workbench/workbench/decision-queue',
  home: '/yuanshu-workbench/workbench/home',
  projectTotal: '/yuanshu-workbench/home?section=project-operations&count=1',
} as const

/** 北京时间业务日期；周报与日报按该日期选择查询周期。 */
function beijingToday(): string {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai', dateStyle: 'short' }).format(new Date())
}

/** 计算日期所在自然周的周一。 */
function weekStartOf(date: string): string {
  const value = new Date(`${date}T00:00:00Z`)
  const weekday = value.getUTCDay() || 7
  value.setUTCDate(value.getUTCDate() - (weekday - 1))
  return value.toISOString().slice(0, 10)
}

/** 按天偏移日期。 */
function shiftDate(date: string, days: number): string {
  const value = new Date(`${date}T00:00:00Z`)
  value.setUTCDate(value.getUTCDate() + days)
  return value.toISOString().slice(0, 10)
}

/** 按月偏移 `YYYY-MM`。 */
function shiftMonth(month: string, delta: number): string {
  const value = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1 + delta, 1))
  return `${value.getUTCFullYear()}-${String(value.getUTCMonth() + 1).padStart(2, '0')}`
}

/** 未登录或缺少租户上下文时的全受限快照。 */
function deniedSnapshot(): MyWorkSnapshot {
  const denied = <T>(): LoadResult<T> => ({ state: 'denied' })
  return {
    profile: denied(),
    briefing: denied(),
    decisions: denied(),
    home: denied(),
    projectTotal: denied(),
    dailyReport: denied(),
    weeklyReport: denied(),
    loadedAt: Date.now(),
  }
}

/**
 * 创建我的工作线上数据源；各来源并行读取并独立降级。
 * @param options - 可替换的 fetch、localStorage 读取器与当天日期。
 * @returns 返回当前员工授权范围内的我的工作快照。
 */
export function createLiveMyWorkSource(options: MyWorkSourceOptions = {}): MyWorkSource {
  const { fetchImpl, storage } = resolveSourceDeps(options)
  return {
    async load(signal: AbortSignal): Promise<MyWorkSnapshot> {
      const auth = readAuth(storage)
      if (auth === undefined) return deniedSnapshot()
      const read = <T>(url: string, parse: (body: unknown) => T | undefined) =>
        readSource(fetchImpl, url, auth.headers, signal, storage, auth, parse)
      const today = (options.today ?? beijingToday)()
      const currentWeekStart = weekStartOf(today)
      const previousWeekStart = shiftDate(currentWeekStart, -7)
      const month = today.slice(0, 7)
      const previousMonth = shiftMonth(month, -1)
      // 经营工作台与项目工作台未启用时不读取对应投影，避免展示超出当前插件授权范围的数据。
      const executive = options.executiveWorkbench !== false
      const projectCount = options.projectTotal !== false
      const [profile, briefing, decisions, home, projectTotal,
        dailyCalendarCurrent, dailyCalendarPrevious, weeklyCurrent, weeklyPrevious] = await Promise.all([
        read(ROUTES.profile, parseMyWorkProfile),
        executive ? read(ROUTES.briefing, parseBriefing) : deniedWorkbench<RawMyWorkBriefing>(),
        executive ? read(ROUTES.decisions, parseDecisionQueue) : deniedWorkbench<RawDecisionQueue>(),
        executive ? read(ROUTES.home, parseWorkbenchHome) : deniedWorkbench<RawWorkbenchHome>(),
        projectCount ? read(ROUTES.projectTotal, parseProjectTotal) : deniedWorkbench<number>(),
        read(`/yuanshu-workbench/daily-reports/calendar?month=${encodeURIComponent(month)}`, parseDailyCalendar),
        read(`/yuanshu-workbench/daily-reports/calendar?month=${encodeURIComponent(previousMonth)}`, parseDailyCalendar),
        read(`/yuanshu-workbench/weekly-reports?period_start=${encodeURIComponent(currentWeekStart)}`, parseWeeklyReport),
        read(`/yuanshu-workbench/weekly-reports?period_start=${encodeURIComponent(previousWeekStart)}`, parseWeeklyReport),
      ])
      const dailyCalendars = [dailyCalendarCurrent, dailyCalendarPrevious]
      let dailyReport: LoadResult<RawDailyReportSnapshot>
      if (!dailyCalendars.some(result => result.state === 'ready')) {
        dailyReport = dailyCalendars.every(result => result.state === 'denied') ? { state: 'denied' } : { state: 'failure' }
      } else {
        const days = dailyCalendars.flatMap(result => result.state === 'ready' ? result.data.days : [])
        const latest = [...days].sort((left, right) => right.date.localeCompare(left.date))[0]
        if (latest === undefined) {
          dailyReport = { state: 'ready', data: { today, days, report: null } }
        } else {
          const detail = await read(`/yuanshu-workbench/daily-reports/${encodeURIComponent(latest.date)}`, parseDailyReport)
          dailyReport = detail.state === 'ready'
            ? { state: 'ready', data: { today, days, report: detail.data } }
            : detail
        }
      }
      const weeklyResults = [weeklyCurrent, weeklyPrevious]
      const weekStarts = [currentWeekStart, previousWeekStart] as const
      const weeklyReport: LoadResult<RawWeeklyReportSnapshot> = weeklyResults.some(result => result.state === 'ready')
        ? {
          state: 'ready',
          data: {
            currentWeekStart,
            weeks: weeklyResults.flatMap((result, index) => result.state === 'ready'
              ? [{ weekStart: weekStarts[index] as string, report: result.data }]
              : []),
          },
        }
        : weeklyResults.every(result => result.state === 'denied') ? { state: 'denied' } : { state: 'failure' }
      signal.throwIfAborted()
      // 请求期间切换账号或租户时丢弃旧身份数据，避免回显上一个账号的投影。
      if (!isAuthCurrent(storage, auth)) return deniedSnapshot()
      return {
        profile,
        briefing,
        decisions,
        home,
        projectTotal,
        dailyReport,
        weeklyReport,
        loadedAt: Date.now(),
      }
    },
  }
}
