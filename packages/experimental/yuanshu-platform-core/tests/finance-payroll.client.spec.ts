/** 工资批次视图模型测试：验证安全字段、独立降级与不填零口径。 */
import { describe, expect, it } from 'vitest'
import type { ExpenditureEvidence } from '../src/client/modules/finance-center/expenditure-model.ts'
import { financePayrollPrompt, financePayrollView } from '../src/client/modules/finance-center/finance-payroll-viewmodel.ts'

function evidence(): ExpenditureEvidence {
  return {
    runs: { state: 'ready', rows: [
      { id: 40, run_no: 'PAY-202612', period: '2026-12', run_type: 'MONTHLY', status: 'PENDING_CONFIRM' },
      { id: 41, run_no: 'PAY-202611', period: '2026-11', run_type: 'MONTHLY', status: 'PAID' },
    ] },
    payroll: { state: 'ready', rows: [
      { id: 1, run_id: 40, employee_id: 1, status: 'DRAFT', gross_cents: 100000 },
      { id: 2, run_id: 40, employee_id: 2, status: 'REVIEWED', gross_cents: 200000 },
      { id: 3, run_id: 41, employee_id: 1, status: 'LOCKED', gross_cents: 150000 },
    ] },
  }
}

describe('财务工资批次视图模型', () => {
  it('只投影批次安全字段、人数与应发参考，不暴露员工个人明细', () => {
    const board = financePayrollView(evidence())
    expect(board.state).toBe('ready')
    expect(board.items.map(item => item.title)).toEqual(['工资批次 PAY-202612', '工资批次 PAY-202611'])
    const pending = board.items[0]
    expect(pending).toMatchObject({ status: '待确认', statusTone: 'warn', amount: '¥3,000.00', amountLabel: '应发参考' })
    expect(pending?.summary).toContain('2 人')
    expect(pending?.summary).toContain('1 条草稿待复核')
    expect(pending?.fields).toEqual([
      { label: '批次号', value: 'PAY-202612' },
      { label: '期间', value: '2026-12' },
      { label: '批次类型', value: 'MONTHLY' },
      { label: '状态', value: '待确认' },
      { label: '覆盖人数', value: '2 人' },
      { label: '草稿明细', value: '1 条' },
      { label: '应发参考', value: '¥3,000.00' },
    ])
    expect(JSON.stringify(pending)).not.toContain('employee_id')
    expect(JSON.stringify(pending)).not.toContain('gross_cents')
  })

  it('批次权限受限时展示状态，不生成伪造批次', () => {
    const board = financePayrollView({ runs: { state: 'denied' }, payroll: { state: 'ready', rows: [] } })
    expect(board).toMatchObject({ state: 'denied', stateLabel: '权限受限', items: [] })
    expect(board.note).toContain('权限受限')
  })

  it('批次可读但明细受限时仍展示批次安全字段，不把人数或金额填零', () => {
    const board = financePayrollView({ runs: evidence().runs, payroll: { state: 'denied' } })
    const pending = board.items[0]
    expect(pending?.status).toBe('待确认')
    expect(pending?.amount).toBeUndefined()
    expect(pending?.summary).toContain('工资明细权限受限')
    expect(pending?.fields.map(field => field.label)).toEqual(['批次号', '期间', '批次类型', '状态'])
    expect(board.note).toContain('工资明细权限受限')
  })

  it('明细为空或金额缺失时不计算应发参考零值', () => {
    const empty = financePayrollView({ runs: evidence().runs, payroll: { state: 'ready', rows: [] } })
    expect(empty.items[0]?.amount).toBeUndefined()
    expect(empty.items[0]?.summary).toContain('人数待核实')
    expect(empty.items[0]?.fields.some(field => field.label === '应发参考')).toBe(false)
    const incomplete = financePayrollView({
      runs: { state: 'ready', rows: [{ id: 40, run_no: 'PAY-202612', period: '2026-12', run_type: 'MONTHLY', status: 'CUSTOM' }] },
      payroll: { state: 'ready', rows: [{ id: 1, run_id: 40, employee_id: 1, status: 'REVIEWED' }] },
    })
    expect(incomplete.items[0]).toMatchObject({ status: 'CUSTOM' })
    expect(incomplete.items[0]?.amount).toBeUndefined()
    expect(incomplete.items[0]?.fields.some(field => field.label === '应发参考')).toBe(false)
  })

  it('未加载工资数据时保持加载占位', () => {
    const board = financePayrollView(undefined)
    expect(board).toMatchObject({ state: 'loading', stateLabel: '正在加载', items: [] })
  })

  it('助手提示携带批次上下文与问题', () => {
    const board = financePayrollView(evidence())
    const item = board.items[0]
    if (item === undefined) throw new Error('缺少工资批次条目')
    const prompt = financePayrollPrompt(item, '核对草稿明细')
    expect(prompt).toContain('工资批次 PAY-202612')
    expect(prompt).toContain('核对草稿明细')
  })
})
