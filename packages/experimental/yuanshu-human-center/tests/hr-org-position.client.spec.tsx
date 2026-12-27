// @vitest-environment jsdom
/** 标准岗位新建与编辑回归：数据层按契约提交，界面校验、保存成功后刷新、失败保留输入。 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { createHrOrgPosition, updateHrOrgPosition } from '../src/client/modules/human-center/hr-org-source.ts'
import { HrOrgCatalogView } from '../src/client/modules/human-center/HrOrgCatalogView.tsx'

afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.unstubAllGlobals()
})

function setupStorage(): void {
  localStorage.setItem('workbench-client-token', 'token')
  localStorage.setItem('yuanshu-active-tenant', '3')
}

const readySnapshot = {
  positions: {
    state: 'ready' as const,
    data: [{ id: '7', name: '研发工程师', code: 'P-RD', description: '负责研发', sequence: '1' }],
  },
}

it('新建与更新标准岗位按接口契约提交字段并校验保存回执', async () => {
  setupStorage()
  const request = vi.fn<typeof fetch>(async () => Response.json({ code: 200, message: 'success', data: {} }))
  vi.stubGlobal('fetch', request)
  await createHrOrgPosition({ name: ' 测试工程师 ', code: ' P-QA ', sequence: ' 2 ', description: ' 负责质量保障 ' },
    new AbortController().signal)
  const [createUrl, createInit] = request.mock.calls[0] ?? []
  expect(createUrl).toBe('/yuanshu-workbench/identity/positions')
  expect(createInit?.method).toBe('POST')
  expect(createInit?.body).toBe('{"name":"测试工程师","code":"P-QA","sequence":"2","description":"负责质量保障"}')
  await updateHrOrgPosition('12', { name: '研发工程师', code: 'P-RD', sequence: '', description: '负责研发与交付' },
    new AbortController().signal)
  const [updateUrl, updateInit] = request.mock.calls[1] ?? []
  expect(updateUrl).toBe('/yuanshu-workbench/identity/positions/12')
  expect(updateInit?.method).toBe('PUT')
  expect(updateInit?.body).toBe('{"name":"研发工程师","sequence":"","description":"负责研发与交付"}')
})

it('标准岗位保存失败时透出后台业务提示并拒绝非法岗位标识', async () => {
  setupStorage()
  vi.stubGlobal('fetch', vi.fn<typeof fetch>(async () => Response.json({ code: 409, message: '岗位编码已存在' })))
  await expect(createHrOrgPosition({ name: '测试工程师', code: 'P-QA', sequence: '', description: '' },
    new AbortController().signal)).rejects.toThrow('岗位编码已存在')
  await expect(updateHrOrgPosition('abc', { name: '研发工程师', code: 'P-RD', sequence: '', description: '' },
    new AbortController().signal)).rejects.toThrow('岗位标识无效。')
})

it('标准岗位目录支持新建与编辑，保存成功后关闭弹窗、提示并刷新目录', async () => {
  const reload = vi.fn()
  const createPosition = vi.fn(async () => {})
  const updatePosition = vi.fn(async () => {})
  render(<HrOrgCatalogView snapshot={readySnapshot} loading={false} failed={false} reload={reload}
    onOpenLedger={() => {}} onCreatePosition={createPosition} onUpdatePosition={updatePosition} />)
  fireEvent.click(screen.getByRole('button', { name: '新建岗位' }))
  const createDialog = await screen.findByRole('dialog', { name: '新建标准岗位' })
  fireEvent.click(within(createDialog).getByRole('button', { name: '保存' }))
  expect(within(createDialog).getByRole('alert').textContent).toContain('请填写岗位名称')
  fireEvent.change(within(createDialog).getByRole('textbox', { name: /岗位名称/ }), { target: { value: '测试工程师' } })
  fireEvent.click(within(createDialog).getByRole('button', { name: '保存' }))
  expect(within(createDialog).getByRole('alert').textContent).toContain('请填写岗位编码')
  fireEvent.change(within(createDialog).getByRole('textbox', { name: /岗位编码/ }), { target: { value: 'P-QA' } })
  fireEvent.change(within(createDialog).getByRole('textbox', { name: /序号/ }), { target: { value: '2' } })
  fireEvent.change(within(createDialog).getByRole('textbox', { name: /职责说明/ }), { target: { value: '负责质量保障' } })
  fireEvent.click(within(createDialog).getByRole('button', { name: '保存' }))
  await waitFor(() => { expect(createPosition).toHaveBeenCalledWith({
    name: '测试工程师', code: 'P-QA', sequence: '2', description: '负责质量保障',
  }) })
  await waitFor(() => { expect(screen.queryByRole('dialog')).toBeNull() })
  expect(reload).toHaveBeenCalledTimes(1)
  expect(screen.getByText('已新建岗位「测试工程师」。')).toBeTruthy()

  fireEvent.click(screen.getByRole('button', { name: '编辑岗位：研发工程师' }))
  const editDialog = await screen.findByRole('dialog', { name: '编辑标准岗位：研发工程师' })
  const codeInput = within(editDialog).getByRole<HTMLInputElement>('textbox', { name: /岗位编码/ })
  expect(codeInput.disabled).toBe(true)
  expect(codeInput.value).toBe('P-RD')
  fireEvent.change(within(editDialog).getByRole('textbox', { name: /岗位名称/ }), { target: { value: '高级研发工程师' } })
  fireEvent.change(within(editDialog).getByRole('textbox', { name: /职责说明/ }), { target: { value: '负责研发与交付' } })
  fireEvent.click(within(editDialog).getByRole('button', { name: '保存' }))
  await waitFor(() => { expect(updatePosition).toHaveBeenCalledWith('7', {
    name: '高级研发工程师', code: 'P-RD', sequence: '1', description: '负责研发与交付',
  }) })
  await waitFor(() => { expect(screen.queryByRole('dialog')).toBeNull() })
  expect(reload).toHaveBeenCalledTimes(2)
  expect(screen.getByText('已保存岗位「高级研发工程师」。')).toBeTruthy()
})

it('标准岗位保存失败时保留弹窗与输入，不提示成功也不刷新目录', async () => {
  const reload = vi.fn()
  const createPosition = vi.fn(async () => { throw new Error('岗位编码已存在') })
  render(<HrOrgCatalogView snapshot={readySnapshot} loading={false} failed={false} reload={reload}
    onOpenLedger={() => {}} onCreatePosition={createPosition} onUpdatePosition={async () => {}} />)
  fireEvent.click(screen.getByRole('button', { name: '新建岗位' }))
  const dialog = await screen.findByRole('dialog', { name: '新建标准岗位' })
  fireEvent.change(within(dialog).getByRole('textbox', { name: /岗位名称/ }), { target: { value: '测试工程师' } })
  fireEvent.change(within(dialog).getByRole('textbox', { name: /岗位编码/ }), { target: { value: 'P-QA' } })
  fireEvent.click(within(dialog).getByRole('button', { name: '保存' }))
  expect((await within(dialog).findByRole('alert')).textContent).toBe('岗位编码已存在')
  expect(within(dialog).getByRole<HTMLInputElement>('textbox', { name: /岗位名称/ }).value).toBe('测试工程师')
  expect(screen.getByRole('dialog', { name: '新建标准岗位' })).toBeTruthy()
  expect(reload).not.toHaveBeenCalled()
  expect(screen.queryByText(/已新建岗位/u)).toBeNull()
})
