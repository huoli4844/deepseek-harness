// @vitest-environment jsdom
/** 财务中心页面展示与交互测试：工作台子视图、单据台账子页签、预算成本、支出与工资。 */
import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach } from 'vitest'
vi.mock('@deepseek-ai/dsh-yuanshu-platform-core/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@deepseek-ai/dsh-yuanshu-platform-core/client')>()
  const partial = await Promise.all([
    (async () => ({ ChartView: ({ spec }: {
      spec: { title: string; kind: string; data?: { labels: readonly string[]; series: readonly { name: string }[] } }
    }) => <div role="img" aria-label={spec.title} data-kind={spec.kind}
      data-series={spec.data?.series.map(item => item.name).join('、')}
      data-labels={spec.data?.labels.join('、')} /> }))(),
    (async () => ({
      RoleBusinessFlow: ({ role }: { readonly role: string }) => <div data-testid="role-business-flow">{role}</div>,
    }))(),
  ])
  return Object.assign({}, actual, ...partial)
})
import { financeBoard } from '../src/client/modules/finance-center/viewmodel.ts'
import { expenditureBoard } from '../src/client/modules/finance-center/expenditure-viewmodel.ts'
import { financeQueue } from '../src/client/modules/finance-center/finance-queue-viewmodel.ts'
import { financePayrollView } from '../src/client/modules/finance-center/finance-payroll-viewmodel.ts'
import type { FinanceSnapshot } from '../src/client/modules/finance-center/model.ts'
import { FinanceScreen } from '../src/client/modules/finance-center/FinanceScreen.tsx'
import { FinanceDetailCards } from '../src/client/modules/finance-center/FinanceDetailCards.tsx'
import { FinanceWorkbench } from '../src/client/modules/finance-center/FinanceWorkbench.tsx'

afterEach(cleanup)

function snapshot(): FinanceSnapshot {
  return {
    projects: { state: 'ready', rows: [
      { code: 'P1', name: '项目甲', managerName: '张工', startDate: '2026-01-01', endDate: '2026-12-31',
        budget: { amount: 1_000_000n, categories: new Map([['材料', 1_000_000n]]), committed: null, forecast: null },
        cost: { amount: 1_200_000n, costs: [{ amount: 1_200_000n, category: '材料', date: '2026-12-01', month: '2026-12' }] } },
      { code: 'P2', name: '项目乙', managerName: '李工', startDate: '', endDate: '',
        budget: { amount: 500_000n, categories: undefined, committed: null, forecast: null },
        cost: { amount: 300_000n, costs: [] } },
    ] },
    contracts: { state: 'ready', rows: [
      { id: 10, code: 'CT-1', total_amount: '100000', status: 'active', contract_type: 'purchase',
        sign_date: '2026-12-01', created_at: '2026-12-01' },
    ] },
    invoices: { state: 'ready', rows: [
      { id: 20, invoice_no: 'INV-1', invoice_amount: '50000', remaining_amount: '50000', payment_status: 'unpaid',
        invoice_date: '2026-12-02', contract_id: '10', payment_request_id: '30', invoice_type: 'vat' },
    ] },
    requests: { state: 'ready', rows: [
      { id: 30, code: 'PR-1', status: 'pending', apply_amount: '50000', currency: 'CNY', payment_type: 'purchase',
        payment_date: '2026-12-18', created_at: '2026-12-10', contract_id: '10' },
      { id: 31, code: 'PR-2', status: 'approved', apply_amount: '20000', paid_amount: '5000', currency: 'CNY',
        payment_date: '2026-12-20', created_at: '2026-12-11' },
    ] },
    expenditure: {
      runs: { state: 'ready', rows: [
        { id: 40, run_no: 'PAY-202612', period: '2026-12', run_type: 'MONTHLY', status: 'PENDING_CONFIRM' },
      ] },
      payroll: { state: 'ready', rows: [
        { id: 1, run_id: 40, employee_id: 1, status: 'DRAFT', gross_cents: 100000 },
        { id: 2, run_id: 40, employee_id: 2, status: 'REVIEWED', gross_cents: 200000 },
      ] },
    },
  }
}

function renderFinance() {
  const data = snapshot()
  const board = financeBoard(data, new Date('2026-12-18T02:00:00+08:00'))
  const queue = financeQueue({ board, snapshot: data, month: '2026-12', mode: 'month', now: new Date('2026-12-18T02:00:00+08:00') })
  const onDetails = vi.fn()
  const onAskAssistant = vi.fn()
  render(<FinanceScreen board={board} loading={false} onDetails={onDetails}
    expenditure={expenditureBoard(data.requests, data.expenditure, '2026-12', 'month')}
    payroll={financePayrollView(data.expenditure)}
    queue={queue} onAskAssistant={onAskAssistant} />)
  return { onDetails, onAskAssistant }
}

describe('财务中心页面', () => {
  it('公司级指标暂未提供时在财务分析展示明确占位，不伪造财务金额', () => {
    render(<FinanceScreen board={financeBoard(undefined, new Date())} loading={false} onDetails={() => {}} />)
    expect(screen.getByRole('tab', { name: '我的工作台' })).toBeTruthy()
    expect(screen.getByRole('tab', { name: '财务分析' })).toBeTruthy()
    expect(screen.getByRole('region', { name: '财务待办队列' })).toBeTruthy()
    expect(screen.getByText('待审批付款申请')).toBeTruthy()
    fireEvent.click(screen.getByRole('tab', { name: '财务分析' }))
    expect(screen.getByText('公司营业收入')).toBeTruthy()
    expect(screen.getByText('公司利润')).toBeTruthy()
    expect(screen.getByText('应收账款账龄')).toBeTruthy()
    expect(screen.getAllByText('暂未提供').length).toBeGreaterThanOrEqual(5)
    expect(screen.getAllByText('— — —').length).toBeGreaterThan(0)
    expect(document.body.textContent).not.toMatch(/B 类|C 类|待接入|字段待确认|契约/u)
    expect(screen.queryByRole('button', { name: /应收账龄.*查看明细/u })).toBeNull()
  })

  it('财务工作台提供业务流程视图并加载对应岗位图谱', () => {
    renderFinance()
    fireEvent.click(screen.getByRole('tab', { name: '业务流程' }))
    expect(screen.getByTestId('role-business-flow').textContent).toBe('finance')
    expect(screen.getByText('业务流程只读展示后台已发布图谱，用于理解财务上下游单据关系。')).toBeTruthy()
  })

  it('页签覆盖工作台、单据台账、项目预算成本与支出工资及其子页签', () => {
    renderFinance()
    for (const name of ['财务工作台', '单据台账', '项目预算与成本', '支出与工资']) {
      expect(screen.getByRole('tab', { name })).toBeTruthy()
    }
    fireEvent.click(screen.getByRole('tab', { name: '单据台账' }))
    expect(screen.getByRole('region', { name: '财务单据台账' })).toBeTruthy()
    for (const name of ['合同', '发票', '付款申请', '费用报销', '发票转让']) {
      expect(screen.getByRole('tab', { name })).toBeTruthy()
    }
    expect(screen.getByRole('button', { name: /^合同 CT-1/ })).toBeTruthy()
    fireEvent.click(screen.getByRole('tab', { name: '发票' }))
    expect(screen.getByRole('button', { name: /^发票 INV-1/ })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /^合同 CT-1/ })).toBeNull()
    fireEvent.click(screen.getByRole('tab', { name: '费用报销' }))
    expect(screen.getByRole('region', { name: '费用报销' })).toBeTruthy()
    expect(screen.getByText('暂未开放')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /报销单/ })).toBeNull()
    expect(document.body.textContent).not.toMatch(/B 类|C 类|字段待确认|待接入|契约/u)
    fireEvent.click(screen.getByRole('tab', { name: '发票转让' }))
    expect(screen.getByRole('region', { name: '发票转让' })).toBeTruthy()
    fireEvent.click(screen.getByRole('tab', { name: '项目预算与成本' }))
    expect(screen.getByRole('tab', { name: '项目预算' })).toBeTruthy()
    expect(screen.getByRole('tab', { name: '成本过账' })).toBeTruthy()
    expect(screen.getByRole('region', { name: '项目预算与成本' })).toBeTruthy()
    fireEvent.click(screen.getByRole('tab', { name: '成本过账' }))
    expect(screen.getByRole('region', { name: '成本过账' })).toBeTruthy()
    expect(screen.getByText('暂未开放')).toBeTruthy()
    fireEvent.click(screen.getByRole('tab', { name: '支出与工资' }))
    expect(screen.getByRole('tab', { name: '支出统计' })).toBeTruthy()
    expect(screen.getByRole('tab', { name: '工资批次' })).toBeTruthy()
    expect(screen.getByRole('region', { name: '支出分类与经营覆盖' })).toBeTruthy()
    expect(screen.getByText('已支出（元）')).toBeTruthy()
  })

  it('财务分析展示指标与图表并支持下钻明细', () => {
    const { onDetails } = renderFinance()
    fireEvent.click(screen.getByRole('tab', { name: '财务分析' }))
    expect(screen.getByText('合同金额')).toBeTruthy()
    expect(screen.getByRole('img', { name: '合同金额趋势' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '查看合同金额明细' }))
    expect(onDetails).toHaveBeenCalledWith('contractAmount')
    fireEvent.click(screen.getByRole('button', { name: '查看合同金额趋势明细' }))
    expect(onDetails).toHaveBeenCalledWith('contractTrend')
    expect(screen.getByRole('img', { name: '合同执行状态' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '查看合同执行状态明细' }))
    expect(onDetails).toHaveBeenCalledWith('contractStatuses')
  })

  it('单据台账支持搜索、查看关联证据并调用财务助手', () => {
    const { onAskAssistant } = renderFinance()
    fireEvent.click(screen.getByRole('tab', { name: '单据台账' }))
    fireEvent.click(screen.getByRole('tab', { name: '发票' }))
    fireEvent.click(screen.getByRole('button', { name: /^发票 INV-1/ }))
    expect(screen.getByRole('heading', { name: '发票 INV-1' })).toBeTruthy()
    const detail = within(screen.getByRole('complementary', { name: '财务对象详情' }))
    expect(detail.getByText('合同 CT-1')).toBeTruthy()
    expect(detail.getByText('付款申请 PR-1')).toBeTruthy()
    expect(detail.getByText('更多信息与帮助')).toBeTruthy()
    fireEvent.click(detail.getByRole('button', { name: '这张发票关联了哪些合同和付款申请？' }))
    expect(onAskAssistant).toHaveBeenCalledWith(expect.stringContaining('发票 INV-1'))
    fireEvent.click(screen.getByRole('tab', { name: '付款申请' }))
    expect(screen.getByRole('button', { name: /^付款申请 PR-1/ })).toBeTruthy()
    fireEvent.change(screen.getByLabelText('搜索单据'), { target: { value: 'PR-2' } })
    expect(screen.getByRole('button', { name: /^付款申请 PR-2/ })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /^付款申请 PR-1/ })).toBeNull()
  })

  it('项目预算与成本按风险筛选项目并展示预算分类与成本构成', () => {
    const { onAskAssistant } = renderFinance()
    fireEvent.click(screen.getByRole('tab', { name: '项目预算与成本' }))
    expect(screen.getByRole('button', { name: /项目 项目甲/ })).toBeTruthy()
    expect(screen.getByRole('button', { name: /项目 项目乙/ })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /超预算 \(1\)/ }))
    expect(screen.getByRole('button', { name: /项目 项目甲/ })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /项目 项目乙/ })).toBeNull()
    expect(screen.getByText('预算分类')).toBeTruthy()
    expect(screen.getByText('成本构成')).toBeTruthy()
    expect(screen.getByText('更多信息与帮助')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '为什么这个项目超预算？' }))
    expect(onAskAssistant).toHaveBeenCalledWith(expect.stringContaining('项目 项目甲'))
  })

  it('工资批次展示安全字段与汇总参考，并可带入对象助手', () => {
    const { onAskAssistant } = renderFinance()
    fireEvent.click(screen.getByRole('tab', { name: '支出与工资' }))
    fireEvent.click(screen.getByRole('tab', { name: '工资批次' }))
    expect(screen.getByRole('region', { name: '工资批次' })).toBeTruthy()
    expect(screen.getByRole('button', { name: /工资批次 PAY-202612/ })).toBeTruthy()
    expect(screen.getByText('覆盖人数')).toBeTruthy()
    expect(screen.getByText('2 人')).toBeTruthy()
    expect(screen.getAllByText('应发参考').length).toBeGreaterThanOrEqual(1)
    expect(screen.getByText('更多信息与帮助')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '这批工资还有哪些草稿未复核？' }))
    expect(onAskAssistant).toHaveBeenCalledWith(expect.stringContaining('工资批次 PAY-202612'))
  })

  it('工资批次未就绪时展示占位说明而非伪造批次', () => {
    render(<FinanceScreen board={financeBoard(undefined, new Date())} loading={false} onDetails={() => {}} />)
    fireEvent.click(screen.getByRole('tab', { name: '支出与工资' }))
    fireEvent.click(screen.getByRole('tab', { name: '工资批次' }))
    expect(screen.getByText('工资批次数据尚未就绪')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /工资批次/ })).toBeNull()
  })

  it('待办队列可筛选、切换详情并调用财务助手', () => {
    const { onDetails, onAskAssistant } = renderFinance()
    expect(screen.getByRole('button', { name: /^付款申请 PR-1/ })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /^付款申请 PR-2/ }))
    expect(screen.getByRole('heading', { name: '付款申请 PR-2' })).toBeTruthy()
    expect(screen.getByText('更多信息与帮助')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '这笔付款的剩余应付和付款计划是什么？' }))
    expect(onAskAssistant).toHaveBeenCalledWith(expect.stringContaining('付款申请 PR-2'))
    fireEvent.change(screen.getByLabelText('财务助手提问'), { target: { value: '帮我生成核对摘要' } })
    fireEvent.click(screen.getByRole('button', { name: '发送' }))
    expect(onAskAssistant).toHaveBeenLastCalledWith(expect.stringContaining('帮我生成核对摘要'))
    fireEvent.click(screen.getByRole('button', { name: '查看付款申请明细' }))
    expect(onDetails).toHaveBeenCalledWith('requests')
    fireEvent.click(screen.getByRole('button', { name: /工资批次 \(1\)/ }))
    expect(screen.getByRole('button', { name: /^工资批次 PAY-202612/ })).toBeTruthy()
  })

  it('明细弹窗使用自适应整窗宽度，并展示统计卡片', () => {
    render(<FinanceDetailCards title="付款申请明细" closeLabel="关闭" emptyLabel="暂无记录" onClose={() => {}}
      cards={[{ key: 'p1', heading: 'PAY-2026-0004', statusLabel: '已审批',
        fields: [{ label: '申请金额（元）', value: '100.00' }, { label: '付款类型', value: 'progress' }] }]} />)
    const dialog = screen.getByRole('dialog', { name: '付款申请明细' })
    expect(dialog.style.width).toBe('1120px')
    expect(dialog.style.maxWidth).toBe('100%')
    expect(screen.getByText('PAY-2026-0004')).toBeTruthy()
    expect(screen.getByText('progress')).toBeTruthy()
  })

  it('未加载快照时静态渲染仍展示工作台队列与待接入占位', () => {
    const html = renderToStaticMarkup(<FinanceScreen board={financeBoard(undefined, new Date())}
      loading={false} onDetails={() => {}} />)
    expect(html).toContain('财务待办队列')
    expect(html).toContain('待审批付款申请')
    expect(html).toContain('— — —')
  })

  it('财务待办队列支持关键词搜索与只看逾期和临期', () => {
    const makeItem = (id: string, group: 'today' | 'follow-up', title: string, filter: 'payments' | 'payroll') => ({
      id, kind: 'payment-pending' as const, filter, group, title, status: '待处理', statusTone: 'warn' as const,
      summary: '摘要', meta: '元信息', tags: ['待处理'], fields: [{ label: '编号', value: id }], steps: [],
      evidence: [], nextStep: '下一步', assistantContext: '上下文', assistantPrompts: ['提示'],
    })
    const today = makeItem('today-1', 'today', '付款申请 PR-1', 'payments')
    const follow = makeItem('follow-1', 'follow-up', '工资批次 PAY-1', 'payroll')
    const queue = {
      items: [today, follow],
      groups: [{ key: 'today' as const, label: '今日', items: [today] }, { key: 'follow-up' as const, label: '后续跟进', items: [follow] }],
      kpis: [], counts: { all: 2, payments: 1, invoices: 0, projects: 0, payroll: 1 }, notices: [],
    }
    render(<FinanceWorkbench queue={queue} loading={false} />)
    expect(screen.getByRole('button', { name: /付款申请 PR-1/ })).toBeTruthy()
    expect(screen.getByRole('button', { name: /工资批次 PAY-1/ })).toBeTruthy()
    fireEvent.change(screen.getByLabelText('搜索财务待办'), { target: { value: 'PAY-1' } })
    expect(screen.getByRole('button', { name: /工资批次 PAY-1/ })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /付款申请 PR-1/ })).toBeNull()
    fireEvent.change(screen.getByLabelText('搜索财务待办'), { target: { value: '' } })
    fireEvent.click(screen.getByRole('button', { name: '只看逾期与临期' }))
    expect(screen.getByRole('button', { name: /付款申请 PR-1/ })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /工资批次 PAY-1/ })).toBeNull()
  })

  it('概览卡下钻到对应风险子集，切换业务域筛选可恢复', () => {
    renderFinance()
    fireEvent.click(screen.getByRole('button', { name: /^已审批待付款/u }))
    expect(screen.getByRole('button', { name: /^付款申请 PR-2/ })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /^付款申请 PR-1/ })).toBeNull()
    expect(screen.getByText('当前筛选：已审批待付款')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /付款申请 \(2\)/ }))
    expect(screen.getByRole('button', { name: /^付款申请 PR-1/ })).toBeTruthy()
    expect(screen.getByRole('button', { name: /^付款申请 PR-2/ })).toBeTruthy()
    expect(screen.queryByText(/当前筛选：/u)).toBeNull()
  })

  it('概览卡的成本超预算项目可下钻到项目预算筛选', () => {
    renderFinance()
    fireEvent.click(screen.getByRole('button', { name: /^成本超预算项目/u }))
    expect(screen.getByRole('tab', { name: '项目预算与成本', selected: true })).toBeTruthy()
    expect(screen.getByRole('button', { name: /项目 项目甲/ })).toBeTruthy()
    expect(screen.getByRole('button', { name: /超预算 \(1\)/ }).getAttribute('aria-pressed')).toBe('true')
  })

  it('财务关注项可下钻到待办筛选或项目预算筛选', () => {
    renderFinance()
    fireEvent.click(screen.getByRole('tab', { name: '财务分析' }))
    fireEvent.click(screen.getByRole('button', { name: /^待审批付款申请/u }))
    expect(screen.getByRole('tab', { name: '我的工作台', selected: true })).toBeTruthy()
    expect(screen.getByRole('button', { name: /^付款申请 PR-1/ })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /^付款申请 PR-2/ })).toBeNull()
    fireEvent.click(screen.getByRole('tab', { name: '财务分析' }))
    fireEvent.click(screen.getByRole('button', { name: /^成本超预算项目/u }))
    expect(screen.getByRole('tab', { name: '项目预算与成本', selected: true })).toBeTruthy()
    expect(screen.getByRole('button', { name: /项目 项目甲/ })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /项目 项目乙/ })).toBeNull()
    expect(screen.getByRole('button', { name: /超预算 \(1\)/ }).getAttribute('aria-pressed')).toBe('true')
  })
})
