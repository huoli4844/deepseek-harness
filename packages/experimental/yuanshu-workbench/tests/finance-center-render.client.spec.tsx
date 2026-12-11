// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach } from 'vitest'
vi.mock('../../yuanshu-doclib/src/client/charts/ChartView.tsx', () => ({ ChartView: ({ spec }: {
  spec: { title: string; kind: string; data?: { labels: readonly string[]; series: readonly { name: string }[] } }
}) => <div role="img" aria-label={spec.title} data-kind={spec.kind}
  data-series={spec.data?.series.map(item => item.name).join('、')}
  data-labels={spec.data?.labels.join('、')} /> }))
import { financeBoard } from '../src/client/modules/finance-center/viewmodel.ts'
import { FinanceScreen } from '../src/client/modules/finance-center/FinanceScreen.tsx'
afterEach(cleanup)

describe('财务中心展示', () => {
  it('未接入公司级口径时展示状态，不伪造财务金额', () => {
    const html = renderToStaticMarkup(<FinanceScreen board={financeBoard(undefined, new Date())}
      loading={false} onDetails={() => {}} />)
    expect(html).toContain('公司级统计口径待接入')
    expect(html).toContain('— — —')
    expect(html).toContain('项目合同总额')
    expect(html).toContain('项目预算总额')
  })

  it('参考看板展示合同、付款、状态与关注项的中文结构', () => {
    const board = financeBoard({ projects: { state: 'ready', rows: [] },
      contracts: { state: 'ready', rows: [{ id: 1, created_at: '2026-12-02', total_amount: 100,
        contract_type: 'sales', status: 'active' }] },
      invoices: { state: 'ready', rows: [{ id: 2, invoice_date: '2026-12-02', payment_status: 'unpaid' }] },
      requests: { state: 'ready', rows: [{ id: 3, status: 'pending', apply_amount: 20, payment_type: 'purchase' }] } },
    new Date('2026-12-05T00:00:00Z'))
    const html = renderToStaticMarkup(<FinanceScreen board={board} loading={false} onDetails={() => {}} />)
    expect(html).toContain('近 6 个月合同金额')
    expect(html).toContain('合同类型分布')
    expect(html).toContain('付款申请状态')
    expect(html).toContain('待审批付款申请')
    expect(html).toContain('销售')
    expect(html.indexOf('项目合同总额')).toBeLessThan(html.indexOf('项目预算总额'))
    expect(html).toMatch(/合同份数<\/span><strong>1<\/strong>/u)
  })

  it('点击统计卡片数值即可查看明细，卡片内没有单独的明细按钮', () => {
    const board = financeBoard({ projects: { state: 'ready', rows: [] }, contracts: { state: 'ready', rows: [] },
      invoices: { state: 'ready', rows: [] }, requests: { state: 'ready', rows: [] } }, new Date())
    const onDetails = vi.fn()
    render(<FinanceScreen board={board} loading={false} onDetails={onDetails} />)
    const card = screen.getByRole('button', { name: '查看项目预算总额明细' })
    expect(within(card).queryAllByRole('button')).toHaveLength(0)
    fireEvent.click(within(card).getByText('0.00'))
    expect(onDetails).toHaveBeenCalledWith('budget')
  })

  it('项目合同查询位于财务中心内容底部', () => {
    const board = financeBoard({ projects: { state: 'ready', rows: [] }, contracts: { state: 'ready', rows: [] },
      invoices: { state: 'ready', rows: [] }, requests: { state: 'ready', rows: [] } }, new Date())
    const html = renderToStaticMarkup(<FinanceScreen board={board} loading={false} onDetails={() => {}}
      contractLedger={<section>项目合同查询区域</section>} />)
    expect(html.indexOf('项目合同查询区域')).toBeGreaterThan(html.indexOf('累计预算分类'))
  })

  it('项目对比采用预算、成本、差额三条折线，图例说明支持切换', () => {
    const project = { code: 'P001', name: '测试项目', managerName: '', startDate: '', endDate: '',
      budget: { amount: 15_000n, categories: undefined, committed: null, forecast: null },
      cost: { amount: 10_000n, costs: [] } }
    const board = financeBoard({ projects: { state: 'ready', rows: [project] },
      contracts: { state: 'ready', rows: [] }, invoices: { state: 'ready', rows: [] },
      requests: { state: 'ready', rows: [] } }, new Date())
    render(<FinanceScreen board={board} loading={false} onDetails={() => {}} />)
    const chart = screen.getByRole('img', { name: '项目预算与成本' })
    expect(chart.getAttribute('data-kind')).toBe('line')
    expect(chart.getAttribute('data-series')).toBe('预算、成本、差额')
    expect(chart.closest('section')?.textContent).toContain('点击图例可显示或隐藏曲线')
  })

  it('累计预算分类使用项目预算与成本的折线图样式，并可筛选分类', () => {
    const project = { code: 'P001', name: '测试项目', managerName: '', startDate: '', endDate: '',
      budget: { amount: 15_000n, categories: new Map([['材料', 10_000n], ['人工', 5_000n]]),
        committed: null, forecast: null }, cost: { amount: 10_000n, costs: [] } }
    const board = financeBoard({ projects: { state: 'ready', rows: [project] },
      contracts: { state: 'ready', rows: [] }, invoices: { state: 'ready', rows: [] },
      requests: { state: 'ready', rows: [] } }, new Date())
    render(<FinanceScreen board={board} loading={false} onDetails={() => {}} />)
    const chart = screen.getByRole('img', { name: '累计预算分类' })
    expect(chart.getAttribute('data-kind')).toBe('line')
    expect(chart.getAttribute('data-series')).toBe('预算')
    expect(chart.closest('[data-project-chart]')?.getAttribute('data-project-chart')).toBe('true')
    fireEvent.click(screen.getByRole('checkbox', { name: '人工' }))
    expect(screen.getByRole('img', { name: '累计预算分类' }).getAttribute('data-labels')).toBe('材料')
  })
})
