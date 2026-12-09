/** 航宇数据代理路径映射：只允许明确登记的本机只读业务查询。 */

const BASE = '/yuanshu-hangyu-data'
const DETAIL = /^\/yuanshu-hangyu-data\/manufacturing\/(orders|work-orders)\/([A-Za-z0-9_-]{1,120})$/u
const LIST = /^\/yuanshu-hangyu-data\/manufacturing\/(orders|work-orders)$/u
const SCENARIOS = new Set(['meta', 'orders', 'work-orders', 'operations', 'equipment', 'materials',
  'workstations', 'bins', 'rules', 'knowledge', 'ontology', 'schedule', 'process-draft', 'events', 'actions', 'metrics'])
const FILTERS = new Set(['page', 'page_size', 'q', 'status', 'sort_by', 'sort_dir'])

/** 路由解析结果；错误状态由宿主直接返回，不访问 Python 服务。 */
export type DataRoute = { readonly upstream: string } | { readonly status: 400 | 404 }

/** 根据请求 URL 解析受控的上游查询路径。 */
export function resolveDataRoute(rawUrl: string): DataRoute {
  if (!rawUrl.startsWith('/')) return { status: 400 }
  let url: URL
  try {
    url = new URL(rawUrl, 'http://localhost')
  } catch {
    return { status: 400 }
  }
  const pathname = url.pathname
  if (pathname === `${BASE}/cost/overview` || pathname === `${BASE}/cost/prototype-data`
    || pathname === `${BASE}/manufacturing/overview`) {
    return url.search ? { status: 400 } : { upstream: pathname.replace(BASE, '/api/v1/hangyu') }
  }
  if (pathname === `${BASE}/manufacturing/scenarios`) {
    const keys = [...url.searchParams.keys()]
    const values = url.searchParams.getAll('domains')
    if (keys.length !== 1 || keys[0] !== 'domains' || values.length !== 1) return { status: 400 }
    const domains = (values[0] ?? '').split(',')
    if (domains.length > SCENARIOS.size || new Set(domains).size !== domains.length
      || domains.some(domain => !SCENARIOS.has(domain))) return { status: 400 }
    return { upstream: `${pathname.replace(BASE, '/api/v1/hangyu')}?domains=${domains.join(',')}` }
  }
  const scenario = /^\/yuanshu-hangyu-data\/manufacturing\/scenarios\/([a-z-]+)$/u.exec(pathname)
  if (scenario) {
    if (url.search) return { status: 400 }
    return SCENARIOS.has(scenario[1] ?? '')
      ? { upstream: pathname.replace(BASE, '/api/v1/hangyu') } : { status: 404 }
  }
  const detail = DETAIL.exec(pathname)
  if (detail) return url.search ? { status: 400 } : { upstream: pathname.replace(BASE, '/api/v1/hangyu') }
  const list = LIST.exec(pathname)
  if (!list) return { status: 404 }
  if ([...url.searchParams.keys()].some(key => !FILTERS.has(key) || url.searchParams.getAll(key).length !== 1)) {
    return { status: 400 }
  }
  const page = url.searchParams.get('page')
  const pageSize = url.searchParams.get('page_size')
  const q = url.searchParams.get('q')
  const status = url.searchParams.get('status')
  const sortBy = url.searchParams.get('sort_by')
  const sortDir = url.searchParams.get('sort_dir')
  if ((page !== null && (!/^[1-9][0-9]{0,5}$/u.test(page) || Number(page) > 100000))
    || (pageSize !== null && (!/^[1-9][0-9]{0,2}$/u.test(pageSize) || Number(pageSize) > 100))
    || (q !== null && q.length > 120)
    || (status !== null && !/^[A-Za-z0-9_-]{1,64}$/u.test(status))
    || (sortBy !== null && !/^[a-z_]{1,40}$/u.test(sortBy))
    || (sortDir !== null && sortDir !== 'asc' && sortDir !== 'desc')) return { status: 400 }
  return { upstream: `${pathname.replace(BASE, '/api/v1/hangyu')}${url.search}` }
}
