// @vitest-environment jsdom
/** 人力阶段工作台与单据对象页交互测试。 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { HrStageWorkbench } from '../src/client/modules/human-center/HrStageWorkbench.tsx'
import { HrResourcePanel } from '../src/client/modules/human-center/HrResourcePanel.tsx'
import type { HrResourceSchema } from '../src/client/modules/human-center/hr-resource-model.ts'
import { humanBoard } from '../src/client/modules/human-center/viewmodel.ts'

const fetchHrRecordPage = vi.hoisted(() => vi.fn())
vi.mock('../src/client/modules/human-center/hr-resource-source.ts', () => ({ fetchHrRecordPage }))

afterEach(() => { cleanup(); fetchHrRecordPage.mockReset() })

const raw = {
  stages: [{ status: 'PROBATION', count: 7 }, { status: 'REGULAR', count: 33 }],
  metrics: { 'probation-overdue': 3, 'contract-due-60': 5, 'probation-due-month': 2 },
  lifecycle: {
    tenure: [],
    events: [{ id: 1, employee_id: 1024, status: 'PROBATION', event_date: '2026-12-15T10:00:00Z' }],
  },
}

it('阶段工作台支持焦点筛选、员工详情与对象助手', () => {
  const onOpen = vi.fn()
  const onAskAssistant = vi.fn()
  render(<HrStageWorkbench board={humanBoard(raw)} loading={false} error={false}
    onOpen={onOpen} onAskAssistant={onAskAssistant} />)
  expect(screen.getByRole('button', { name: /试用期评估逾期/ })).toBeTruthy()
  expect(screen.getAllByText('员工 #1024').length).toBeGreaterThan(0)
  expect(screen.getByRole('heading', { name: '员工 #1024' })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '生成试用期评估跟进摘要' }))
  expect(onAskAssistant).toHaveBeenCalledWith(expect.stringContaining('员工 #1024'))
  fireEvent.change(screen.getByLabelText('人力助手提问'), { target: { value: '帮我写提醒' } })
  fireEvent.click(screen.getByRole('button', { name: '发送' }))
  expect(onAskAssistant).toHaveBeenLastCalledWith(expect.stringContaining('帮我写提醒'))
  fireEvent.click(screen.getByRole('button', { name: '查看试用评估' }))
  expect(onOpen).toHaveBeenCalledWith('employee', 'probation-reviews')
  fireEvent.click(screen.getByRole('button', { name: /^在职合同 33$/ }))
  expect(screen.getByRole('heading', { name: '在职合同阶段' })).toBeTruthy()
})

it('单据对象页展示列表、选中详情与对象助手', async () => {
  const schema: HrResourceSchema = {
    title: '劳动合同', description: '合同台账', statusField: 'status', states: ['ACTIVE', 'OVERDUE'],
    statusLabels: { ACTIVE: '生效中', OVERDUE: '已到期' },
    fields: [
      { name: 'contract_no', title: '合同编号', type: 'string', widget: undefined, enumLabels: {} },
      { name: 'status', title: '状态', type: 'string', widget: undefined, enumLabels: {} },
      { name: 'employee', title: '员工', type: 'string', widget: undefined, enumLabels: {} },
    ],
  }
  fetchHrRecordPage.mockResolvedValue({
    items: [
      { id: 1, contract_no: 'HT-1', status: 'ACTIVE', employee: '张三' },
      { id: 2, contract_no: 'HT-2', status: 'OVERDUE', employee: '李四' },
    ],
    total: 2,
  })
  const onAskAssistant = vi.fn()
  render(<HrResourcePanel resources={[{ id: 'contracts', label: '劳动合同' }]} resource="contracts"
    schema={schema} onResourceChange={() => {}} onAskAssistant={onAskAssistant} intro={<div>页面介绍</div>} />)
  await waitFor(() => { expect(screen.getByRole('button', { name: /HT-1/ })).toBeTruthy() })
  expect(screen.getByText('页面介绍')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: /HT-2/ }))
  const detail = within(screen.getByRole('complementary', { name: '人力单据详情' }))
  expect(detail.getByRole('heading', { name: 'HT-2' })).toBeTruthy()
  fireEvent.click(detail.getByRole('button', { name: '生成这项记录的核对摘要' }))
  expect(onAskAssistant).toHaveBeenCalledWith(expect.stringContaining('HT-2'))
})
