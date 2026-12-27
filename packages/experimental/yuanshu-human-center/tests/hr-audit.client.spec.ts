// @vitest-environment jsdom
/** 人力单据只读数据：操作历史与员工引用对账的请求路径、解析与展示转换。 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { fetchHrRecordHistory, fetchHrReferenceAudit } from '../src/client/modules/human-center/hr-audit-source.ts'
import { hrAuditDriftRows, hrAuditOrphanRows, hrHistoryRows } from '../src/client/modules/human-center/hr-audit-viewmodel.ts'
import { parseHrSchemaMap } from '../src/client/modules/human-center/hr-resource-viewmodel.ts'

beforeEach(() => {
  localStorage.setItem('workbench-client-token', 'token')
  localStorage.setItem('yuanshu-active-tenant', '3')
})

afterEach(() => {
  vi.unstubAllGlobals()
  localStorage.clear()
})

it('读取单据操作历史并转换动作、状态与北京时间', async () => {
  const fetcher = vi.fn(async (_url: string, _init?: RequestInit) => Response.json({
    code: 200,
    data: [
      { action_code: 'UPDATE', id: 5769, operated_at: '2026-12-22T18:19:04.937067+08:00', operated_by: 12, previous_status: 'APPROVED', status: 'HANDOVER' },
      { action_code: 'CREATE', id: 5766, operated_at: '2026-12-22T18:19:04.101497+08:00', previous_status: null, status: 'PENDING' },
    ],
  }))
  vi.stubGlobal('fetch', fetcher)
  const entries = await fetchHrRecordHistory('offboardings', 80, new AbortController().signal)
  expect(fetcher.mock.calls[0]?.[0]).toBe('/yuanshu-workbench/organization/hr-records/offboardings/history/80')
  expect(entries).toHaveLength(2)
  const schema = parseHrSchemaMap({
    offboardings: {
      title: '离职单', description: '', status_field: 'status',
      states: ['PENDING', 'APPROVED', 'HANDOVER'],
      status_labels: [{ value: 'PENDING', label: '待审批' }, { value: 'APPROVED', label: '已批准' }, { value: 'HANDOVER', label: '交接中' }],
      field_defs: [{ name: 'status', title: '状态', type: 'string' }],
    },
  }).offboardings
  const rows = hrHistoryRows(entries, schema)
  expect(rows[0]).toMatchObject({
    action: '更新', operatedAt: '2026-12-22 18:19:04', operator: '操作人 #12', statusChange: '已批准 → 交接中',
  })
  expect(rows[1]).toMatchObject({ action: '创建', statusChange: '待审批' })
})

it('读取引用对账并转换展示行，缺失值保留占位符', async () => {
  const fetcher = vi.fn(async (_url: string, _init?: RequestInit) => Response.json({
    code: 200,
    data: {
      tenant_id: 3,
      orphan_references: [{ table: 'hr_employee_lifecycle', employee_id: 38, count: 1 }, { table: 'hr_contracts' }],
      department_drift: [{
        tenant_id: 3, user_id: 56, member_department: 0, user_department: 769,
        has_user_drift: 1, has_position_drift: 0,
      }],
    },
  }))
  vi.stubGlobal('fetch', fetcher)
  const audit = await fetchHrReferenceAudit(new AbortController().signal)
  expect(fetcher.mock.calls[0]?.[0]).toBe('/yuanshu-workbench/organization/hr-records/reference-audit')
  expect(audit.tenantId).toBe(3)
  expect(hrAuditOrphanRows(audit)).toEqual([
    { key: 'hr_employee_lifecycle-38-0', table: 'hr_employee_lifecycle', employee: '员工 #38', count: '1' },
    { key: 'hr_contracts-unknown-1', table: 'hr_contracts', employee: '—', count: '—' },
  ])
  expect(hrAuditDriftRows(audit)).toEqual([
    { key: '56-0', user: '用户 #56', memberDepartment: '未分配部门', userDepartment: '部门 #769',
      userDrift: '是', positionDrift: '否' },
  ])
  expect(hrAuditDriftRows(audit, {
    userNames: new Map([['56', '王管理']]),
    departmentNames: new Map([['769', '管理中心']]),
  })).toEqual([
    { key: '56-0', user: '王管理（#56）', memberDepartment: '未分配部门', userDepartment: '管理中心',
      userDrift: '是', positionDrift: '否' },
  ])
})

it('引用对账缺少必需数组时拒绝响应，不把缺字段当作空列表', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ code: 200, data: { tenant_id: 3, orphan_references: [] } })))
  await expect(fetchHrReferenceAudit(new AbortController().signal)).rejects.toThrow('员工引用对账响应无效')
})
