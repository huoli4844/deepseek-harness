import { describe, expect, it } from 'vitest'
import { loadOperatingOverview } from '../src/operating-overview.ts'

const ok = (data: unknown) => ({ ok: true, json: async () => ({ code: 200, data }) })

describe('公司运营模块覆盖', () => {
  it('按完整项目列表统计任务和风险，独立保留其他模块结果', async () => {
    const request = async (input: URL) => {
      const path = input.pathname
      if (path.endsWith('/projects')) return ok({ items: [{ code: 'A' }, { code: 'B' }], total: 2 })
      if (path.endsWith('/A/tasks')) return ok({ items: [{}], total: 3 })
      if (path.endsWith('/B/tasks')) return ok({ items: [], total: 0 })
      if (path.endsWith('/A/risks')) return ok({ items: [{}], total: 1 })
      if (path.endsWith('/B/risks')) return ok({ items: [{}], total: 2 })
      if (path.endsWith('/users')) return ok({ list: [{}], total: 8 })
      if (path.endsWith('/hr/lifecycle/overview')) return ok({
        stages: [
          { status: 'PROBATION', count: 2 }, { status: 'REGULAR', count: 3 },
          { status: 'CHANGING', count: 1 }, { status: 'RESIGNING', count: 0 },
        ],
        metrics: { 'departures-month': 2, 'contract-due-60': 3 },
      })
      return ok({ items: [{}], total: 11 })
    }
    const result = await loadOperatingOverview('https://example.test', {}, new AbortController().signal, request)
    expect(result).toEqual({ taskRecords: 3, riskRecords: 3, userRecords: 8, inventoryRecords: 11,
      supplierRecords: 11, pendingSuppliers: 11, materialRecords: 11, workCenters: 11,
      inspectionRecords: 11, ncmOrders: 11, qualityExceptions: 11,
      employeeHeadcount: 6, monthlyDepartures: 2, contractDue60: 3 })
  })

  it('项目模块失败时不将任务和风险记作零', async () => {
    const request = async (input: URL) => (input.pathname.endsWith('/projects') || input.pathname.endsWith('/contracts'))
      ? { ok: false, json: async () => ({}) }
      : input.pathname.endsWith('/users') ? ok({ list: [], total: 0 }) : ok({ items: [], total: 0 })
    const result = await loadOperatingOverview('https://example.test', {}, new AbortController().signal, request)
    expect(result).toEqual({ userRecords: 0, inventoryRecords: 0, customerRecords: 0, missingContacts: 0,
      supplierRecords: 0, pendingSuppliers: 0, materialRecords: 0, workCenters: 0,
      inspectionRecords: 0, ncmOrders: 0, qualityExceptions: 0 })
  })
})

it('按北京时间跨年统计六个完整月，只计已签销售合同', async () => {
  const rows = [
    { id: 1, contract_type: 'sales', status: 'active', signed_date: '2026-12-31', total_amount: '120' },
    { id: 2, contract_type: 'sales', status: 'draft', signed_date: '2026-12-31', total_amount: 99 },
    { id: 3, contract_type: 'purchase', status: 'active', signed_date: '2026-12-31', total_amount: 300 },
  ]
  const request = async (url: URL) => url.pathname.endsWith('/contracts')
    ? ok({ items: rows, total: rows.length }) : ok({ items: [], total: 0 })
  const result = await loadOperatingOverview('https://example.test', {}, new AbortController().signal,
    request, new Date('2026-12-31T17:00:00Z'))
  expect(result.salesMonths).toHaveLength(6)
  expect(result.salesMonths?.[0]).toEqual({ month: '2026-07', amount: 0 })
  expect(result.salesMonths?.at(-1)).toEqual({ month: '2026-12', amount: 120 })
})

it('核对跨页客户的对接信息，供应商查询失败仍保留客情结果', async () => {
  const request = async (url: URL) => {
    if (!url.pathname.endsWith('/customers')) return { ok: false, json: async () => ({}) }
    const first = url.searchParams.get('page') === '1'
    return ok({ total: 2, items: [{ id: first ? 1 : 2, contact_person: '联系人', contact_phone: '', contact_email: first ? 'a@example.org' : '' }] })
  }
  const result = await loadOperatingOverview('https://example.test', {}, new AbortController().signal, request)
  expect(result).toEqual({ customerRecords: 2, missingContacts: 1 })
})
