/**
 * 项目待办「我的工作」贡献：读取项目工作台个人事项（任务、风险、门禁、里程碑），
 * 交由宿主在概览与待办汇总页统一展示，点击事项跳转到项目工作台，不执行写操作。
 */
import type {
  MyWorkContributionData,
  MyWorkContributionItemsSource,
  PluginWorkItem,
} from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { ProjectHome } from './project-home-model.ts'
import { mergeAssistantPersonal } from './project-home-merge.ts'
import { personalWorkbenchView } from './project-workbench-viewmodel.ts'

const PROJECT_PANEL_ID = 'yuanshu-project-management'
const DENIED_TEXT = '项目工作台需要完成授权或登录后查看个人待办，请前往项目工作台。'
const FAILURE_TEXT = '项目待办读取失败，请稍后刷新重试。'
const LOADING_TEXT = '正在读取项目待办……'
const TITLE_LABELS = new Set(['任务名称', '风险事项', '门禁名称', '里程碑'])
const DUE_FIELD_LABELS: Readonly<Record<string, string>> = {
  tasks: '计划结束', risks: '处理期限', gates: '计划日期', milestones: '计划日期',
}

/** 项目贡献数据请求结果的最小 fetch 契约，测试可注入假实现。 */
export interface ProjectContributionFetchResponse {
  readonly ok: boolean
  readonly status: number
  json(): Promise<unknown>
}

/** 项目贡献数据源的最小 fetch 与鉴权读取契约。 */
export interface ProjectContributionFetchInit {
  readonly headers: Readonly<Record<string, string>>
  readonly signal: AbortSignal
  readonly cache: 'no-store'
}

/** 项目贡献数据源依赖，测试可注入假 fetch 与鉴权头。 */
export interface ProjectMyWorkOptions {
  readonly fetchImpl?: ((url: string, init: ProjectContributionFetchInit) => Promise<ProjectContributionFetchResponse>) | undefined
  readonly readAuth?: (() => Readonly<Record<string, string>> | undefined) | undefined
}

function defaultAuth(): Readonly<Record<string, string>> | undefined {
  if (typeof localStorage === 'undefined') return undefined
  const token = localStorage.getItem('workbench-client-token') ?? ''
  const tenant = localStorage.getItem('yuanshu-active-tenant') ?? ''
  if (token.trim() === '' || tenant.trim() === '') return undefined
  return { authorization: `Bearer ${token}`, 'X-Active-Tenant': tenant }
}

type ProjectHomeResult =
  | { readonly state: 'ready'; readonly home: ProjectHome }
  | { readonly state: 'denied' | 'failure' }

async function readProjectHome(
  fetchImpl: NonNullable<ProjectMyWorkOptions['fetchImpl']>,
  headers: Readonly<Record<string, string>>,
  signal: AbortSignal,
): Promise<ProjectHomeResult> {
  const get = (url: string) => fetchImpl(url, { headers, signal, cache: 'no-store' })
  try {
    const [baseResult, assistantResult] = await Promise.allSettled([
      get('/yuanshu-workbench/home?section=project-operations&basic=1'),
      get('/yuanshu-workbench/home?section=assistant'),
    ])
    if (baseResult.status === 'rejected') {
      if (signal.aborted) throw baseResult.reason
      return { state: 'failure' }
    }
    const base = baseResult.value
    if (base.status === 401 || base.status === 403 || base.status === 424) return { state: 'denied' }
    if (!base.ok) return { state: 'failure' }
    let home = await base.json() as ProjectHome
    if ((home.risks === undefined || home.my_tasks === undefined)
      && assistantResult.status === 'fulfilled' && assistantResult.value.ok) {
      try {
        home = mergeAssistantPersonal(home, await assistantResult.value.json())
      } catch (error) {
        // 岗位个人投影不可用时保留项目档案，不推断个人事项。
        void error
      }
    }
    return { state: 'ready', home }
  } catch (error) {
    if (signal.aborted) throw error
    console.warn('[yuanshu] project my-work load failed', error instanceof Error ? error.name : 'unknown error')
    return { state: 'failure' }
  }
}

/**
 * 将项目工作台首页响应的个人事项映射为我的工作贡献数据。
 * @param home - 项目工作台首页响应。
 * @returns 贡献数据；未返回个人字段时保持空事项并说明。
 */
export function projectMyWorkData(home: ProjectHome): MyWorkContributionData {
  const view = personalWorkbenchView(home)
  const base = { loadingText: LOADING_TEXT, deniedText: DENIED_TEXT, failureText: FAILURE_TEXT }
  if (!view.hasPersonalField) {
    return {
      ...base,
      state: 'ready',
      items: [],
      emptyText: '当前工作台未返回个人待办明细；可前往项目工作台查看个人任务、风险、门禁与里程碑。',
    }
  }
  const items: PluginWorkItem[] = []
  for (const section of view.sections) {
    if (section.state !== 'available') continue
    for (const row of section.rows) {
      const summary = row.fields
        .filter(field => field.value !== undefined && field.value !== '' && !TITLE_LABELS.has(field.label))
        .map(field => `${field.label}：${field.value}`)
        .join(' · ')
      const dueLabel = DUE_FIELD_LABELS[section.key]
      const dueValue = dueLabel === undefined ? undefined : row.fields.find(field => field.label === dueLabel)?.value
      const dueDate = dueValue !== undefined && /^\d{4}-\d{2}-\d{2}/u.test(dueValue) ? dueValue.slice(0, 10) : undefined
      items.push({
        id: `${section.key}:${row.key}`,
        title: row.title,
        status: section.title,
        summary,
        meta: row.projectName ?? '',
        tone: section.key === 'risks' ? 'warn' : 'neutral',
        ...(dueDate === undefined ? {} : { dueDate }),
      })
    }
  }
  const incomplete = view.sections.some(section => section.state === 'unavailable')
  return {
    ...base,
    state: 'ready',
    items,
    summary: `共 ${items.length} 项${incomplete ? ' · 部分来源未就绪' : ''}`,
    emptyText: incomplete
      ? '项目待办来源未全部就绪，当前无法确认是否还有未展示事项。'
      : '当前没有分配给你的项目待办事项。',
  }
}

/**
 * 创建项目待办贡献数据源；可注入假 fetch 与鉴权用于离线验证。
 * @param options - 可替换的 fetch 实现与鉴权读取函数。
 * @returns 供「我的工作」概览区块与待办汇总页使用的贡献数据源。
 */
export function createProjectMyWorkContribution(options: ProjectMyWorkOptions = {}): MyWorkContributionItemsSource {
  const fetchImpl = options.fetchImpl ?? ((url, init) => fetch(url, {
    headers: { ...init.headers }, signal: init.signal, cache: init.cache,
  }))
  const readAuth = options.readAuth ?? defaultAuth
  return {
    panelId: PROJECT_PANEL_ID,
    openLabel: '打开项目工作台',
    async load(signal: AbortSignal): Promise<MyWorkContributionData> {
      const headers = readAuth()
      const base = { loadingText: LOADING_TEXT, deniedText: DENIED_TEXT, failureText: FAILURE_TEXT }
      if (headers === undefined) return { ...base, state: 'denied', items: [] }
      const result = await readProjectHome(fetchImpl, headers, signal)
      if (result.state !== 'ready') {
        return result.state === 'denied'
          ? { ...base, state: 'denied', items: [] }
          : { ...base, state: 'failure', items: [] }
      }
      return projectMyWorkData(result.home)
    },
  }
}
