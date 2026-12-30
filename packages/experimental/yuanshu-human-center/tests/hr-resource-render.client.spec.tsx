// @vitest-environment jsdom
/** 人力阶段工作台与单据对象页交互测试。 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { HrStageWorkbench } from '../src/client/modules/human-center/HrStageWorkbench.tsx'
import { HrResourcePanel } from '../src/client/modules/human-center/HrResourcePanel.tsx'
import type { HrResourceSchema } from '../src/client/modules/human-center/hr-resource-model.ts'
import { humanBoard } from '../src/client/modules/human-center/viewmodel.ts'

const source = vi.hoisted(() => ({
  fetchHrRecordPage: vi.fn(),
  fetchHrFieldOptions: vi.fn(),
  createHrRecord: vi.fn(),
  updateHrRecord: vi.fn(),
  deleteHrRecord: vi.fn(),
  uploadHrFile: vi.fn(),
}))
vi.mock('../src/client/modules/human-center/hr-resource-source.ts', () => source)

afterEach(() => {
  cleanup()
  for (const fn of Object.values(source)) fn.mockReset()
})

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

it('阶段工作台展示完整员工名单、支持打开员工 360，并将风险卡下钻到对应名单', () => {
  const onOpen = vi.fn()
  const onOpenView = vi.fn()
  const onOpenEmployee = vi.fn()
  const board = humanBoard({
    ...raw,
    stages: [{ status: 'PROBATION', count: 2 }, { status: 'REGULAR', count: 1 }],
    lifecycle: { tenure: [], events: [] },
  })
  const members = [
    { id: 101, nickname: '张三', lifecycle_status: 'PROBATION', department_name: '质量部', position_name: '检验员' },
    { id: 102, nickname: '李四', lifecycle_status: 'PROBATION', department_name: '质量部' },
    { id: 103, nickname: '王五', lifecycle_status: 'REGULAR', department_name: '研发部' },
  ]
  render(<HrStageWorkbench board={board} members={members} loading={false} error={false}
    onOpen={onOpen} onOpenView={onOpenView} onOpenEmployee={onOpenEmployee} />)
  expect(screen.getAllByText('张三').length).toBeGreaterThan(0)
  expect(screen.getAllByText('李四').length).toBeGreaterThan(0)
  fireEvent.click(screen.getByRole('button', { name: /李四/ }))
  fireEvent.click(screen.getByRole('button', { name: '查看员工 360' }))
  expect(onOpenEmployee).toHaveBeenCalledWith('102')
  fireEvent.change(screen.getByRole('searchbox', { name: '搜索阶段员工' }), { target: { value: '李四' } })
  expect(screen.getByRole('button', { name: /李四/ })).toBeTruthy()
  expect(screen.queryByText('张三')).toBeNull()
  fireEvent.change(screen.getByRole('searchbox', { name: '搜索阶段员工' }), { target: { value: '查无此人' } })
  expect(screen.getByText('没有匹配的阶段员工。')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: /合同 60 天内到期/ }))
  expect(onOpenView).toHaveBeenCalledWith('employee', 'view:contract-tracker', 'focus:contract-due')
  fireEvent.click(screen.getByRole('button', { name: /试用期评估逾期/ }))
  expect(onOpenView).toHaveBeenLastCalledWith('employee', 'view:probation-calendar', 'focus:probation-overdue')
})

it('传入初始关键字时按关键字读取单据', async () => {
  source.fetchHrRecordPage.mockResolvedValue({ items: [], total: 0 })
  render(<HrResourcePanel resources={[{ id: 'contracts', label: '劳动合同' }]} resource="contracts"
    schema={undefined} onResourceChange={() => {}} initialKeyword="HT-9" />)
  await waitFor(() => {
    expect(source.fetchHrRecordPage).toHaveBeenCalledWith('contracts', expect.objectContaining({ keyword: 'HT-9' }), expect.anything())
  })
})

it('单据对象页展示列表、选中详情与对象助手', async () => {
  const schema: HrResourceSchema = {
    title: '劳动合同', description: '合同台账', statusField: 'status', states: ['ACTIVE', 'OVERDUE'],
    statusLabels: { ACTIVE: '生效中', OVERDUE: '已到期' },
    fields: [
      { name: 'contract_no', title: '合同编号', type: 'string', widget: undefined, enumLabels: {} },
      { name: 'status', title: '状态', type: 'string', widget: undefined, enumLabels: {} },
      { name: 'employee_id', title: '员工', type: 'string', widget: undefined, enumLabels: {} },
    ],
  }
  source.fetchHrRecordPage.mockResolvedValue({
    items: [
      { id: 1, contract_no: 'HT-1', status: 'ACTIVE', employee_id: '张三' },
      { id: 2, contract_no: 'HT-2', status: 'OVERDUE', employee_id: '李四' },
    ],
    total: 2,
  })
  const onAskAssistant = vi.fn()
  render(<HrResourcePanel resources={[{ id: 'contracts', label: '劳动合同' }]} resource="contracts"
    schema={schema} onResourceChange={() => {}} onAskAssistant={onAskAssistant} intro={<div>页面介绍</div>} />)
  await waitFor(() => { expect(screen.getByRole('button', { name: /HT-1/ })).toBeTruthy() })
  expect(screen.getByRole('button', { name: /HT-1/ }).textContent).toContain('员工：张三')
  expect(screen.getByRole('button', { name: /HT-1/ }).textContent).not.toContain('合同编号')
  expect(screen.getByText('页面介绍')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: /HT-2/ }))
  const detail = within(screen.getByRole('complementary', { name: '人力单据详情' }))
  expect(detail.getByRole('heading', { name: 'HT-2' })).toBeTruthy()
  expect(detail.getByText('更多信息与帮助')).toBeTruthy()
  fireEvent.click(detail.getByRole('button', { name: '生成这项记录的核对摘要' }))
  expect(onAskAssistant).toHaveBeenCalledWith(expect.stringContaining('HT-2'))
})

it('单据详情按状态流转规则提供动作按钮，确认后只提交状态字段', async () => {
  const schema: HrResourceSchema = {
    title: '录用单', description: '', statusField: 'status', states: ['DRAFT', 'PENDING_APPROVAL', 'APPROVED'],
    statusLabels: { DRAFT: '草稿', PENDING_APPROVAL: '待审批', APPROVED: '已批准' },
    transitions: ['DRAFT', 'DRAFT>PENDING_APPROVAL', 'PENDING_APPROVAL>APPROVED'],
    fields: [
      { name: 'offer_no', title: '录用单号', type: 'string', widget: 'input', enumLabels: {} },
      { name: 'status', title: '状态', type: 'string', widget: 'select', enumLabels: {} },
    ],
  }
  source.fetchHrRecordPage.mockResolvedValue({ items: [{ id: 8, offer_no: 'OF-1', status: 'DRAFT' }], total: 1 })
  source.updateHrRecord.mockResolvedValue({ id: 8 })
  render(<HrResourcePanel resources={[{ id: 'offers', label: '录用单' }]} resource="offers"
    schema={schema} onResourceChange={() => {}} />)
  await waitFor(() => { expect(screen.getByRole('button', { name: /OF-1/ })).toBeTruthy() })
  const flow = screen.getByRole('region', { name: '状态流转' })
  expect(within(flow).queryByRole('button', { name: '流转为草稿' })).toBeNull()
  fireEvent.click(within(flow).getByRole('button', { name: '流转为待审批' }))
  expect(await screen.findByRole('dialog', { name: '流转录用单状态' })).toBeTruthy()
  expect(screen.getByText(/确认将「OF-1」流转为「待审批」/u)).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '确认流转' }))
  await waitFor(() => {
    expect(source.updateHrRecord).toHaveBeenCalledWith('offers', 8, { status: 'PENDING_APPROVAL' }, expect.anything())
  })
  expect(await screen.findByText('状态已更新为「待审批」，列表已刷新。')).toBeTruthy()
})

it('流转后状态的单据仍提供编辑入口，编辑表单不展示状态字段', async () => {
  const schema: HrResourceSchema = {
    title: '录用单', description: '', statusField: 'status', states: ['DRAFT', 'PENDING_APPROVAL'],
    statusLabels: { DRAFT: '草稿', PENDING_APPROVAL: '待审批' },
    transitions: ['DRAFT', 'DRAFT>PENDING_APPROVAL'],
    fields: [
      { name: 'offer_no', title: '录用单号', type: 'string', widget: 'input', enumLabels: {} },
      { name: 'status', title: '状态', type: 'string', widget: 'select', enumLabels: {} },
    ],
  }
  source.fetchHrRecordPage.mockResolvedValue({ items: [{ id: 8, offer_no: 'OF-1', status: 'PENDING_APPROVAL' }], total: 1 })
  render(<HrResourcePanel resources={[{ id: 'offers', label: '录用单' }]} resource="offers"
    schema={schema} onResourceChange={() => {}} />)
  await waitFor(() => { expect(screen.getByRole('button', { name: /OF-1/ })).toBeTruthy() })
  const detail = within(screen.getByRole('complementary', { name: '人力单据详情' }))
  fireEvent.click(detail.getByRole('button', { name: '编辑' }))
  const dialog = await screen.findByRole('dialog', { name: '编辑录用单' })
  expect(within(dialog).queryByRole('combobox', { name: '状态' })).toBeNull()
  expect(within(dialog).getByText(/状态字段只能通过「下一步」推进/u)).toBeTruthy()
})

it('员工主档详情不展示后台未提供的操作历史区块', async () => {
  source.fetchHrRecordPage.mockResolvedValue({ items: [{ id: 12, nickname: '张三' }], total: 1 })
  render(<HrResourcePanel resources={[{ id: 'members', label: '员工主档' }]} resource="members"
    schema={undefined} onResourceChange={() => {}} />)
  await waitFor(() => { expect(screen.getByRole('button', { name: /记录 #12/ })).toBeTruthy() })
  expect(screen.queryByRole('region', { name: '操作历史' })).toBeNull()
})

it('支持按 schema 新增、编辑与删除人力单据记录，并为文件引用字段上传文件', async () => {
  const schema: HrResourceSchema = {
    title: '背景调查', description: '背调台账', statusField: 'status', states: ['DRAFT'], statusLabels: { DRAFT: '草稿' },
    fields: [
      { name: 'offer_id', title: '录用单', type: 'integer', widget: 'number', enumLabels: {}, required: true },
      { name: 'consent_file_id', title: '背调单独授权文件', type: 'integer', widget: 'reference', enumLabels: {}, reference: 'files' },
    ],
  }
  source.fetchHrRecordPage.mockResolvedValue({ items: [], total: 0 })
  source.uploadHrFile.mockResolvedValue({ id: 321, name: '背调授权.pdf' })
  source.createHrRecord.mockResolvedValue({ id: 9 })
  render(<HrResourcePanel resources={[{ id: 'background-checks', label: '背景调查' }]} resource="background-checks"
    schema={schema} onResourceChange={() => {}} />)
  await waitFor(() => { expect(screen.getByText('暂无符合条件的记录。')).toBeTruthy() })
  fireEvent.click(screen.getByRole('button', { name: '新增记录' }))
  expect(await screen.findByRole('dialog', { name: '新增背景调查' })).toBeTruthy()
  fireEvent.change(screen.getByLabelText(/录用单/u), { target: { value: '56' } })
  const fileInput = document.querySelector<HTMLInputElement>('input[type="file"]')
  expect(fileInput).not.toBeNull()
  const file = new File(['content'], '授权.pdf', { type: 'application/pdf' })
  if (fileInput !== null) fireEvent.change(fileInput, { target: { files: [file] } })
  expect(await screen.findByText('背调授权.pdf')).toBeTruthy()
  expect(source.uploadHrFile).toHaveBeenCalledWith(file, expect.anything())
  expect(source.fetchHrFieldOptions).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: '保存' }))
  await waitFor(() => {
    expect(source.createHrRecord).toHaveBeenCalledWith('background-checks', { offer_id: 56, consent_file_id: 321 }, expect.anything())
  })
  expect(await screen.findByText('记录已新增，列表已刷新。')).toBeTruthy()
})

it('支持按 schema 新增、编辑与删除人力单据记录', async () => {
  const schema: HrResourceSchema = {
    title: '劳动合同', description: '合同台账', statusField: 'status', states: ['ACTIVE'], statusLabels: { ACTIVE: '生效中' },
    fields: [
      { name: 'contract_no', title: '合同编号', type: 'string', widget: 'input', enumLabels: {}, required: true },
      { name: 'contract_type', title: '合同类型', type: 'string', widget: 'select', enumLabels: { FIXED: '固定期限' },
        options: [{ value: 'FIXED', label: '固定期限' }], required: true },
      { name: 'employee_id', title: '员工', type: 'integer', widget: 'reference', enumLabels: {}, required: true, reference: 'members' },
      { name: 'start_date', title: '合同起始日', type: 'string', widget: 'date', enumLabels: {}, required: true },
      { name: 'notes', title: '备注', type: 'string', widget: 'textarea', enumLabels: {} },
      { name: 'status', title: '状态', type: 'string', widget: 'select', enumLabels: { ACTIVE: '生效中' },
        options: [{ value: 'ACTIVE', label: '生效中' }] },
    ],
  }
  source.fetchHrRecordPage.mockResolvedValue({
    items: [{ id: 1, contract_no: 'HT-1', contract_type: 'FIXED', employee_id: 9, start_date: '2026-01-01', notes: '旧备注', status: 'ACTIVE',
      _reference_labels: { employee_id: '张三' } }],
    total: 1,
  })
  source.fetchHrFieldOptions.mockResolvedValue([{ value: '9', label: '张三' }])
  source.createHrRecord.mockResolvedValue({ id: 3 })
  source.updateHrRecord.mockResolvedValue({ id: 1 })
  source.deleteHrRecord.mockResolvedValue({ id: 1 })
  render(<HrResourcePanel resources={[{ id: 'contracts', label: '劳动合同' }]} resource="contracts"
    schema={schema} onResourceChange={() => {}} />)
  await waitFor(() => { expect(screen.getByRole('button', { name: /HT-1/ })).toBeTruthy() })

  fireEvent.click(screen.getByRole('button', { name: '新增记录' }))
  expect(await screen.findByRole('dialog', { name: '新增劳动合同' })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '保存' }))
  expect(screen.getByRole('alert').textContent).toContain('请填写必填字段')
  fireEvent.change(screen.getByLabelText(/合同编号/u), { target: { value: 'HT-3' } })
  fireEvent.change(screen.getByLabelText(/合同类型/u), { target: { value: 'FIXED' } })
  fireEvent.focus(screen.getByRole('combobox', { name: '员工' }))
  fireEvent.click(await screen.findByRole('option', { name: '张三' }))
  fireEvent.change(screen.getByLabelText(/合同起始日/u), { target: { value: '2026-12-21' } })
  fireEvent.change(screen.getByLabelText(/备注/u), { target: { value: '新增备注' } })
  fireEvent.click(screen.getByRole('button', { name: '保存' }))
  await waitFor(() => {
    expect(source.createHrRecord).toHaveBeenCalledWith('contracts', {
      contract_no: 'HT-3', contract_type: 'FIXED', employee_id: 9, start_date: '2026-12-21', notes: '新增备注',
    }, expect.anything())
  })
  expect(await screen.findByText('记录已新增，列表已刷新。')).toBeTruthy()

  await waitFor(() => { expect(screen.getByRole('button', { name: /HT-1/ })).toBeTruthy() })
  fireEvent.click(screen.getByRole('button', { name: /HT-1/ }))
  fireEvent.click(screen.getByRole('button', { name: '编辑' }))
  expect(await screen.findByRole('dialog', { name: '编辑劳动合同' })).toBeTruthy()
  fireEvent.change(screen.getByLabelText(/备注/u), { target: { value: '更新备注' } })
  fireEvent.click(screen.getByRole('button', { name: '保存' }))
  await waitFor(() => {
    expect(source.updateHrRecord).toHaveBeenCalledWith('contracts', 1, { notes: '更新备注' }, expect.anything())
  })
  expect(await screen.findByText('记录已保存，列表已刷新。')).toBeTruthy()

  fireEvent.click(screen.getByRole('button', { name: '删除' }))
  expect(await screen.findByRole('dialog', { name: '删除劳动合同' })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '确认删除' }))
  await waitFor(() => {
    expect(source.deleteHrRecord).toHaveBeenCalledWith('contracts', 1, expect.anything())
  })
  expect(await screen.findByText('记录已删除，列表已刷新。')).toBeTruthy()
})
