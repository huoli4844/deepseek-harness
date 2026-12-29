// @vitest-environment jsdom
/** 项目经理专题验证正式字段、分页请求、中文字典及局部失败，不连接真实后台。 */
import { afterEach, expect, it, vi } from 'vitest'
import { loadProjectManagement, projectDictionary } from '../src/client/modules/platform-home/project-management-source.ts'
import {
  managementFilter, managementNumber, managementOverview, managementRows, managementSort, managementTotal,
} from '../src/client/modules/platform-home/project-management-viewmodel.ts'

afterEach(() => { localStorage.clear(); vi.unstubAllGlobals() })

it('字典中文来自服务端，未知值明确标记而非猜测，空字段不补零', () => {
  const dictionaries = { ss_project_risk_status: projectDictionary({ items: [{ value: 'open', label: '待处理' }] }) }
  const result = { dictionaries, data: { items: [{ id: 4, title: '交付风险', status: 'open', risk_level: 'unknown' }] } }
  const rows = managementRows('risks', result)
  expect(rows[0]?.cells.status).toBe('待处理')
  expect(rows[0]?.cells.risk_level).toBe('未定义标签（unknown）')
  expect(rows[0]?.cells.deadline).toBeUndefined()
  expect(result.data.items[0]?.status).toBe('open')
})

it('预算执行率保留实际十进制数值，缺少财务不制造利润与零金额', () => {
  const card = { code: 'P', name: '项目', stage: 'design', status: 'active' }
  const view = managementOverview(card, { dictionaries: {}, data: { project: { goals: '实现目标' } },
    finance: { budget_total: '1000.50', actual_cost: '250.125', currency: 'CNY' } })
  expect(view.metrics.find(item => item.label === '预算执行率')?.value).toBe('25.0%')
  expect(view.metrics.find(item => item.label === '毛利润')?.value).toBeUndefined()
  expect(view.description[0]?.value).toBe('实现目标')
  expect(managementNumber('')).toBeUndefined()
  expect(managementTotal({ total: 0 })).toBe(0)
  expect(managementTotal({})).toBeUndefined()
  expect(managementNumber('Infinity')).toBeUndefined()
})

it('查询变更透传后台页码与当前员工身份，不读取其他专题', async () => {
  localStorage.setItem('workbench-client-token', 'test-token')
  localStorage.setItem('yuanshu-active-tenant', 'tenant')
  const fetcher = vi.fn(async (url: string) => Response.json({ code: 200,
    data: url.includes('dicts') ? [{ value: 'draft', label: '草稿' }] : { items: [], total: 41 } }))
  vi.stubGlobal('fetch', fetcher)
  const result = await loadProjectManagement('P001', 'changes', 2, new AbortController().signal)
  expect(fetcher.mock.calls.map(call => call[0])).toEqual([
    '/yuanshu-workbench/projects/P001/changes?page=2&page_size=20', '/yuanshu-workbench/dicts/ss_project_change_status',
  ])
  expect(fetcher).toHaveBeenCalledWith('/yuanshu-workbench/projects/P001/changes?page=2&page_size=20',
    expect.objectContaining({ headers: { authorization: 'Bearer test-token', 'X-Active-Tenant': 'tenant' } }))
  expect(result.data?.total).toBe(41)
  expect(result.dictionaries.ss_project_change_status?.draft).toBe('草稿')
})

it('财务拒绝与字典失败不抹去项目档案，主接口权限拒绝可明确提示', async () => {
  localStorage.setItem('workbench-client-token', 'test-token')
  vi.stubGlobal('fetch', vi.fn(async (url: string) => url.endsWith('/P001')
    ? Response.json({ code: 200, data: { project: { name: '项目' } } })
    : Response.json({ code: 403 }, { status: 403 })))
  const result = await loadProjectManagement('P001', 'overview', 1, new AbortController().signal)
  expect(result.data?.project).toEqual({ name: '项目' })
  expect(result.error).toBeUndefined()
  expect(result.financeError).toBeTruthy()
  expect(result.dictionaryError).toBe(true)
  const denied = await loadProjectManagement('P001', 'tasks', 1, new AbortController().signal)
  expect(denied.error).toContain('无权')
})

it('门禁专题读取 shaoshi_gate_status 字典并用正式标签展示门禁状态', async () => {
  localStorage.setItem('workbench-client-token', 'test-token')
  localStorage.setItem('yuanshu-active-tenant', 'tenant')
  const fetcher = vi.fn(async (url: string) => Response.json({ code: 200, data: url.includes('dicts')
    ? [{ value: 'pending', label: '待评审' }]
    : { items: [{ id: 11, gate_code: 'G-03', gate_name: '样件评审门禁', gate_seq: 3, gate_status: 'pending' }], total: 1 } }))
  vi.stubGlobal('fetch', fetcher)
  const result = await loadProjectManagement('P001', 'gates', 1, new AbortController().signal)
  expect(fetcher.mock.calls.map(call => call[0])).toEqual([
    '/yuanshu-workbench/projects/P001/gates', '/yuanshu-workbench/dicts/shaoshi_gate_status',
  ])
  expect(result.dictionaries.shaoshi_gate_status?.pending).toBe('待评审')
  expect(managementRows('gates', result)[0]?.cells.status).toBe('待评审')
  expect(managementRows('gates', result)[0]?.record).toMatchObject({ id: 11, gate_code: 'G-03' })
})

it('负责人与处理人列把无效标识显示为未分配，其余显示账号编号', () => {
  const tasks = managementRows('tasks', { dictionaries: {}, data: { items: [
    { id: 1, name: '装配', owner_user_id: 0 }, { id: 2, name: '检测', owner_user_id: 8 },
  ] } })
  expect(tasks[0]?.cells.owner_user_id).toBe('未分配')
  expect(tasks[1]?.cells.owner_user_id).toBe('账号 #8')
  const risks = managementRows('risks', { dictionaries: {}, data: { items: [{ id: 3, title: '交期风险' }] } })
  expect(risks[0]?.cells.handler_user_id).toBe('未分配')
})

it('数值排序不改动原有记录顺序', () => {
  const rows = [{ key: 'a', cells: { hours: 10 } }, { key: 'b', cells: { hours: 2 } }]
  expect(managementSort(rows, 'hours', false).map(row => row.key)).toEqual(['b', 'a'])
  expect(rows[0]?.key).toBe('a')
})

it('关键词筛选只匹配当前已加载记录的展示列，空白关键词返回全部记录', () => {
  const rows = [
    { key: '1', cells: { name: '电机装配', status: '进行中' } },
    { key: '2', cells: { name: '样件评审', status: '待评审' } },
  ]
  expect(managementFilter(rows, '  ').map(row => row.key)).toEqual(['1', '2'])
  expect(managementFilter(rows, ' 电机 ').map(row => row.key)).toEqual(['1'])
  expect(managementFilter(rows, '待评审').map(row => row.key)).toEqual(['2'])
  expect(managementFilter(rows, '不存在')).toEqual([])
})
