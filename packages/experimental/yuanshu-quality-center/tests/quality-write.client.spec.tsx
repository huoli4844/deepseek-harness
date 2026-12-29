// @vitest-environment jsdom
/** 质量写操作验证：字段预填、字段待确认降级、二次确认、失败保留输入、成功回执后重读数据。 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
vi.mock('@deepseek-ai/dsh-yuanshu-platform-core/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@deepseek-ai/dsh-yuanshu-platform-core/client')>()
  const partial = await Promise.all([
    (async () => ({ ChartView: () => null }))(),
    (async () => ({ RoleBusinessFlow: () => null }))(),
  ])
  return Object.assign({}, actual, ...partial)
})
import { QualityCenter } from '../src/client/modules/quality-center/index.ts'
import { qualityActionView, QUALITY_WRITE_PERMISSIONS } from '../src/client/modules/quality-center/quality-write.ts'
import type { QualityRead, QualitySnapshot } from '../src/client/modules/quality-center/model.ts'
import { BusinessWriteError } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { zh } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { WorkbenchT } from '@deepseek-ai/dsh-yuanshu-platform-core/client'

const strings: Readonly<Record<string, string>> = zh
const t: WorkbenchT = (key, params) =>
  Object.entries(params ?? {}).reduce((text, [name, value]) => text.replaceAll(`{${name}}`, String(value)), strings[key] ?? key)

const snapshot: QualitySnapshot = {
  inspections: { state: 'ready', rows: [
    { id: 101, code: 'INSP-101', arrival_id: 21, inspected_qty: 10, defective_qty: 1, conclusion: 'pending',
      status: 'pending', inspected_at: '2026-12-18T02:00:00Z', remark: '首批来料', inspector_user_id: 7 },
  ] },
  'ncm-orders': { state: 'ready', rows: [
    { id: 201, code: 'NCM-201', defective_qty: 3, disposition: 'rework', disposition_qty: 2, severity: 'major',
      status: 'processing', deadline: '2026-12-22T00:00:00Z', remark: '待返工确认', handler_user_id: 7 },
  ] },
  'quality-exceptions': { state: 'ready', rows: [
    { id: 301, code: 'EXC-301', title: '来料尺寸异常', status: 'open', severity: 'major',
      deadline: '2026-12-25T00:00:00Z', description: '批次异常', root_cause: '供应商加工偏移',
      correction_action: '返工复检', preventive_action: '加严来料抽检', handler_user_id: 7 },
  ] },
  'inspection-plans': { state: 'ready', rows: [] },
  arrivals: { state: 'ready', rows: [] },
  identity: { state: 'ready', userId: 7 },
}

afterEach(cleanup)

function firstRow(read: QualityRead): Readonly<Record<string, unknown>> {
  if (read.state !== 'ready') return {}
  return read.rows[0] ?? {}
}

it('质量写操作按已确认契约构造路径、字段与请求体，字段缺失时返回待确认说明', () => {
  const inspection = qualityActionView('inspection', firstRow(snapshot.inspections))
  expect(inspection.action?.path).toBe('/api/v1/apps/shaoshi/inspections/101')
  expect(inspection.action?.method).toBe('PUT')
  expect(inspection.action?.permission).toBe(QUALITY_WRITE_PERMISSIONS.updateInspection)
  expect(inspection.action?.initialValues).toMatchObject({ arrival_id: '21', inspected_qty: '10', conclusion: 'pending' })
  expect(inspection.action?.fields.find(field => field.name === 'arrival_id')?.required).toBe(true)
  expect(inspection.action?.fields.find(field => field.name === 'conclusion')?.type).toBe('text')
  expect(inspection.action?.buildBody({ arrival_id: '21', inspected_qty: '10', conclusion: 'passed', defective_qty: '',
    status: '', inspected_at: '', remark: '' })).toEqual({ arrival_id: 21, inspected_qty: 10, conclusion: 'passed' })
  expect(() => inspection.action?.buildBody({ arrival_id: '0', inspected_qty: '10' })).toThrow('到货记录标识必须是正整数')
  expect(qualityActionView('inspection', { id: 1, inspected_qty: 10 }).hint).toContain('暂不可办理')
  expect(qualityActionView('ncm', { id: 2 }).hint).toContain('缺少不合格数量')
  expect(qualityActionView('exception', { id: 3, code: 'EXC' }).hint).toContain('缺少异常标题')
  expect(qualityActionView('exception', { title: '缺标识' }).hint).toContain('缺少编号')
  const ncm = qualityActionView('ncm', firstRow(snapshot['ncm-orders']))
  expect(ncm.action?.path).toBe('/api/v1/apps/shaoshi/ncm-orders/201')
  expect(ncm.action?.permission).toBe(QUALITY_WRITE_PERMISSIONS.updateException)
})

it('检验记录登记结论经二次确认提交，失败保留弹窗与输入，成功后重新读取质量数据', async () => {
  const source = vi.fn(async () => snapshot)
  const write = vi.fn()
    .mockRejectedValueOnce(new BusinessWriteError(403, '当前账号没有该操作权限。'))
    .mockResolvedValueOnce(undefined)
  render(<QualityCenter t={t} source={source} write={write} />)
  fireEvent.click(screen.getByRole('tab', { name: '检验与任务' }))
  fireEvent.click(await screen.findByRole('button', { name: '登记检验结论' }))
  const dialog = within(await screen.findByRole('dialog', { name: /登记检验结论/ }))
  expect(dialog.getByLabelText(/到货记录标识/)).toHaveProperty('value', '21')
  expect(dialog.getByLabelText(/检验数量/)).toHaveProperty('value', '10')
  expect(dialog.getByLabelText(/检验结论/)).toHaveProperty('value', 'pending')
  expect(dialog.getByLabelText(/不合格数量/)).toHaveProperty('value', '1')
  fireEvent.change(dialog.getByLabelText(/检验结论/), { target: { value: 'passed' } })
  fireEvent.click(dialog.getByRole('button', { name: '下一步：确认提交' }))
  fireEvent.click(dialog.getByRole('button', { name: '确认检验结论' }))
  expect(await dialog.findByRole('alert')).toHaveProperty('textContent', '当前账号没有该操作权限。')
  const expectedBody = { arrival_id: 21, inspected_qty: 10, conclusion: 'passed', defective_qty: 1, status: 'pending',
    inspected_at: '2026-12-18T02:00:00Z', remark: '首批来料' }
  expect(write).toHaveBeenCalledWith('/api/v1/apps/shaoshi/inspections/101', 'PUT', expectedBody)
  fireEvent.click(dialog.getByRole('button', { name: '返回修改' }))
  expect(dialog.getByLabelText(/检验结论/)).toHaveProperty('value', 'passed')
  fireEvent.click(dialog.getByRole('button', { name: '下一步：确认提交' }))
  fireEvent.click(dialog.getByRole('button', { name: '确认检验结论' }))
  expect(await dialog.findByText('提交成功')).toBeTruthy()
  await waitFor(() => { expect(source).toHaveBeenCalledTimes(2) })
  expect(write).toHaveBeenLastCalledWith('/api/v1/apps/shaoshi/inspections/101', 'PUT', expectedBody)
  fireEvent.click(dialog.getByRole('button', { name: '完成' }))
  await waitFor(() => { expect(screen.queryByRole('dialog')).toBeNull() })
})

it('不合格品单登记处置与质量异常更新进展只提交已确认字段', async () => {
  const write = vi.fn(async () => undefined)
  render(<QualityCenter t={t} source={async () => snapshot} write={write} />)
  fireEvent.click(screen.getByRole('tab', { name: '不合格与异常' }))
  fireEvent.click(await screen.findByRole('button', { name: '登记处置' }))
  const ncmDialog = within(await screen.findByRole('dialog', { name: /登记处置/ }))
  expect(ncmDialog.getByLabelText(/不合格数量/)).toHaveProperty('value', '3')
  expect(ncmDialog.getByLabelText(/处置方式/)).toHaveProperty('value', 'rework')
  fireEvent.change(ncmDialog.getByLabelText(/处置方式/), { target: { value: 'scrap' } })
  fireEvent.change(ncmDialog.getByLabelText(/处置数量/), { target: { value: '3' } })
  fireEvent.click(ncmDialog.getByRole('button', { name: '下一步：确认提交' }))
  fireEvent.click(ncmDialog.getByRole('button', { name: '确认处置' }))
  expect(await ncmDialog.findByText('提交成功')).toBeTruthy()
  expect(write).toHaveBeenCalledWith('/api/v1/apps/shaoshi/ncm-orders/201', 'PUT', {
    defective_qty: 3, disposition: 'scrap', disposition_qty: 3, severity: 'major', status: 'processing',
    deadline: '2026-12-22T00:00:00Z', remark: '待返工确认',
  })
  fireEvent.click(ncmDialog.getByRole('button', { name: '完成' }))
  await waitFor(() => { expect(screen.queryByRole('dialog')).toBeNull() })
  fireEvent.click(screen.getByRole('tab', { name: '质量异常' }))
  fireEvent.click(await screen.findByRole('button', { name: '更新异常进展' }))
  const exceptionDialog = within(await screen.findByRole('dialog', { name: /更新异常进展/ }))
  expect(exceptionDialog.getByLabelText(/异常标题/)).toHaveProperty('value', '来料尺寸异常')
  fireEvent.change(exceptionDialog.getByLabelText(/状态/), { target: { value: 'closed' } })
  fireEvent.click(exceptionDialog.getByRole('button', { name: '下一步：确认提交' }))
  fireEvent.click(exceptionDialog.getByRole('button', { name: '确认更新' }))
  expect(await exceptionDialog.findByText('提交成功')).toBeTruthy()
  expect(write).toHaveBeenLastCalledWith('/api/v1/apps/shaoshi/quality-exceptions/301', 'PUT', {
    title: '来料尺寸异常', status: 'closed', severity: 'major', deadline: '2026-12-25T00:00:00Z',
    description: '批次异常', root_cause: '供应商加工偏移', correction_action: '返工复检', preventive_action: '加严来料抽检',
  })
})

it('个人工作台提供写入口，缺少必填字段或标识时只显示字段待确认说明', async () => {
  const pending: QualitySnapshot = {
    ...snapshot,
    inspections: { state: 'ready', rows: [
      { id: 101, code: 'INSP-READY', arrival_id: 21, inspected_qty: 10, defective_qty: 0,
        status: 'pending', conclusion: 'pending', inspector_user_id: 7 },
      { id: 102, code: 'INSP-PENDING', inspected_qty: 10, status: 'pending', inspector_user_id: 7 },
    ] },
    'ncm-orders': { state: 'ready', rows: [
      { id: 201, code: 'NCM-PENDING', handler_user_id: 7, status: 'open', severity: 'major' },
    ] },
  }
  const write = vi.fn(async () => undefined)
  render(<QualityCenter t={t} source={async () => pending} write={write} />)
  fireEvent.click(await screen.findByRole('button', { name: /INSP-READY/ }))
  fireEvent.click(screen.getByRole('button', { name: '登记检验结论' }))
  const dialog = within(await screen.findByRole('dialog', { name: /登记检验结论/ }))
  fireEvent.click(dialog.getByRole('button', { name: '下一步：确认提交' }))
  fireEvent.click(dialog.getByRole('button', { name: '确认检验结论' }))
  expect(await dialog.findByText('提交成功')).toBeTruthy()
  expect(write).toHaveBeenCalledWith('/api/v1/apps/shaoshi/inspections/101', 'PUT', {
    arrival_id: 21, inspected_qty: 10, defective_qty: 0, status: 'pending', conclusion: 'pending',
  })
  fireEvent.click(dialog.getByRole('button', { name: '完成' }))
  await waitFor(() => { expect(screen.queryByRole('dialog')).toBeNull() })
  fireEvent.click(screen.getByRole('button', { name: /INSP-PENDING/ }))
  expect(screen.getByText('暂不可办理：缺少到货记录编号或检验数量，请先在检验单据中补齐。')).toBeTruthy()
  expect(screen.queryByRole('button', { name: '登记检验结论' })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: /NCM-PENDING/ }))
  expect(screen.getByText('暂不可办理：缺少不合格数量，请先在不合格品单中补齐。')).toBeTruthy()
  expect(screen.queryByRole('button', { name: '登记处置' })).toBeNull()
})
