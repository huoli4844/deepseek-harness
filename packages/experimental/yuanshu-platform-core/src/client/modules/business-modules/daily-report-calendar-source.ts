/** 本人日报的只读与人工保存数据层，校验月历和详情字段；只访问宿主白名单，不依赖 React。 */
import { field } from '../../../business-forms/model.ts'
import { createCredentialGuard } from '../business-forms/source.ts'

/** 日历中的状态来自后台，不以本地工作记录代替提交状态。 */
export interface DailyReportDay {
  readonly date: string
  readonly status: 'draft' | 'submitted'
}

/** 日报人工出处引用，保存时原样回传。 */
export interface DailyReportEvidenceRef {
  readonly session_id: string
  readonly seq: number
}

/** 日报可编辑草稿字段。 */
export interface DailyReportDraft {
  readonly completed_work: string
  readonly in_progress_work: string
  readonly planned_work: string
  readonly issues_and_risks: string
  readonly need_support: string
}

/** 日报正文仅保留正式数据库/API 中已定义的字段。 */
export interface DailyCalendarReport extends DailyReportDraft {
  readonly work_date: string
  readonly status: 'draft' | 'submitted'
  readonly version: number
  readonly evidence_refs: readonly DailyReportEvidenceRef[]
  readonly submitted_at?: string
}

/** 人工保存或提交日报所需的请求参数。 */
export interface SaveCalendarDailyReportInput {
  readonly draft: DailyReportDraft
  readonly evidenceRefs: readonly DailyReportEvidenceRef[]
  readonly expectedVersion: number
  readonly requestId: string
  readonly status: 'draft' | 'submitted'
}

async function request(path: string, signal: AbortSignal, write?: object): Promise<unknown> {
  const token = localStorage.getItem('workbench-client-token')
  if (!token) throw Object.assign(new Error('YuanShu login required'), { status: 401 })
  const sameAccount = createCredentialGuard()
  const headers: Record<string, string> = {
    authorization: `Bearer ${token}`, 'X-Active-Tenant': localStorage.getItem('yuanshu-active-tenant') ?? '',
  }
  if (write !== undefined) headers['content-type'] = 'application/json'
  const response = await fetch(`/yuanshu-workbench/daily-reports/${path}`, {
    method: write === undefined ? 'GET' : 'PUT', signal, headers,
    ...(write === undefined ? {} : { body: JSON.stringify(write) }),
  })
  if (!sameAccount() || !response.ok) {
    throw Object.assign(new Error('YuanShu daily report unavailable'), { status: response.status })
  }
  const body: unknown = await response.json()
  const code = field(body, 'code')
  if (code !== undefined && ![0, 200, 201, '0', '200', '201'].some(value => value === code)) {
    throw new Error('Invalid daily response')
  }
  return field(body, 'data')
}

function parseReport(value: unknown, date: string): DailyCalendarReport | null {
  if (value === null) return null
  const status = field(value, 'status')
  if (field(value, 'work_date') !== date || (status !== 'draft' && status !== 'submitted')) {
    throw new Error('Invalid daily report')
  }
  const text = (key: string) => {
    const result = field(value, key)
    if (result === null) return ''
    if (typeof result !== 'string') throw new Error('Invalid daily report content')
    return result
  }
  const version = field(value, 'version')
  if (typeof version !== 'number' || !Number.isSafeInteger(version) || version < 0) throw new Error('Invalid daily report version')
  const refs = field(value, 'evidence_refs')
  if (!Array.isArray(refs)) throw new Error('Invalid daily report evidence')
  const evidence: DailyReportEvidenceRef[] = refs.map((item) => {
    const session = field(item, 'session_id'), seq = field(item, 'seq')
    if (typeof session !== 'string' || typeof seq !== 'number' || !Number.isSafeInteger(seq) || seq < 0) {
      throw new Error('Invalid daily report evidence')
    }
    return { session_id: session, seq }
  })
  const submitted = field(value, 'submitted_at')
  return {
    work_date: date, status, version, evidence_refs: evidence,
    completed_work: text('completed_work'), in_progress_work: text('in_progress_work'),
    planned_work: text('planned_work'), issues_and_risks: text('issues_and_risks'), need_support: text('need_support'),
    ...(typeof submitted === 'string' && submitted !== '' ? { submitted_at: submitted } : {}),
  }
}

/** 一次读取所选月份的日报状态，日期不在该月或重复时拒绝响应。 */
export async function loadDailyCalendar(month: string, signal: AbortSignal): Promise<readonly DailyReportDay[]> {
  const data = await request(`calendar?month=${encodeURIComponent(month)}`, signal)
  const days = field(data, 'days')
  if (field(data, 'month') !== month || !Array.isArray(days)) throw new Error('Invalid daily calendar')
  const seen = new Set<string>()
  return days.map((value) => {
    const date = field(value, 'work_date'), status = field(value, 'status')
    if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/u.test(date) || date.slice(0, 7) !== month || seen.has(date)
      || (status !== 'draft' && status !== 'submitted')) throw new Error('Invalid daily calendar day')
    seen.add(date)
    return { date, status }
  })
}

/** 按所选日期读取本人日报；不存在与查询失败严格区分。 */
export async function loadCalendarDailyReport(date: string, signal: AbortSignal): Promise<DailyCalendarReport | null> {
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(date)) throw new Error('Invalid daily report date')
  const data = await request(encodeURIComponent(date), signal)
  return parseReport(field(data, 'report'), date)
}

/**
 * 人工保存草稿或提交日报；按后台契约携带版本与幂等请求号。
 * @param date - 工作日期（YYYY-MM-DD）。
 * @param input - 草稿正文、出处、期望版本、请求号与目标状态。
 * @param signal - 请求取消信号。
 * @returns 后台回读的日报结果。
 */
export async function saveCalendarDailyReport(date: string, input: SaveCalendarDailyReportInput,
  signal: AbortSignal): Promise<DailyCalendarReport> {
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(date)) throw new Error('Invalid daily report date')
  const data = await request(encodeURIComponent(date), signal, {
    ...input.draft, evidence_refs: input.evidenceRefs, expected_version: input.expectedVersion,
    request_id: input.requestId, status: input.status,
  })
  const report = parseReport(field(data, 'report'), date)
  if (report === null) throw new Error('Invalid daily report receipt')
  return report
}
