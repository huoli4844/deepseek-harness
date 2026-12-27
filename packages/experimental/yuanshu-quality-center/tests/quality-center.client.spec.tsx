// @vitest-environment jsdom
/** 质量中心渲染验证降级、期间切换、明细排序分页和切页加载；图表引擎隔离，避免依赖画布。 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { createElement, type ReactNode } from 'react'
import { Context } from '@deepseek-ai/cordis'
import { afterEach, expect, it, vi } from 'vitest'
vi.mock('@deepseek-ai/dsh-yuanshu-platform-core/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@deepseek-ai/dsh-yuanshu-platform-core/client')>()
  const partial = await Promise.all([
    (async () => ({ ChartView: ({ spec }: { spec: { title: string } }) => <div role="img" aria-label={spec.title} /> }))(),
    (async () => ({
      RoleBusinessFlow: ({ role }: { readonly role: string }) => <div data-testid="role-business-flow">{role}</div>,
    }))(),
    (async () => ({ isHangyuTenant: () => false }))(),
  ])
  return Object.assign({}, actual, ...partial) as typeof actual
})
const panelProps = vi.hoisted(() => [] as { readonly onAskAssistant?: (prompt: string) => void }[])
vi.mock('../src/client/panel.tsx', () => ({
  Panel: (props: { readonly onAskAssistant?: (prompt: string) => void }) => { panelProps.push(props); return null },
}))
import * as qualityPlugin from '../src/client/index.ts'
import { QualityCenter } from '../src/client/modules/quality-center/index.ts'
import { QualityKpis } from '../src/client/modules/quality-center/QualityOverview.tsx'
import { zh } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { WorkbenchT } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { QualitySnapshot } from '../src/client/modules/quality-center/model.ts'
import { menuForRole } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { flattenEntries } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
const strings: Readonly<Record<string, string>> = zh
const t: WorkbenchT = (key, params) =>
  Object.entries(params ?? {}).reduce((text, [name, value]) => text.replaceAll(`{${name}}`, String(value)), strings[key] ?? key)
const snapshot: QualitySnapshot = {
  inspections: { state: 'ready', rows: Array.from({ length: 23 }, (_, i) => ({ id: i + 1, code: `INSP-${String(i + 1).padStart(2, '0')}`,
    inspected_qty: 10, defective_qty: 1, status: 'completed', conclusion: 'FAILED', created_at: '2026-11-25T10:00:00Z' })) },
  'ncm-orders': { state: 'denied' }, 'quality-exceptions': { state: 'ready', rows: [] },
  'inspection-plans': { state: 'ready', rows: [] }, arrivals: { state: 'ready', rows: [] },
  identity: { state: 'ready', userId: 7 },
}
afterEach(cleanup)
it('质量岗位平铺显示质量中心并置顶，菜单名称提供中文', () => {
  for (const role of ['quality', 'assurance'] as const) {
    const entries = flattenEntries(menuForRole(role).find(section => section.id === 'business')!.entries)
    expect(entries[0]?.id).toBe('quality-center')
    expect(entries[0]?.label).toBe('quality.nav')
  }
  expect(zh['quality.nav']).toBe('质量工作台')
})
it('检验记录数卡片只保留标题和数值，不在下方重复显示单位', () => {
  const { container } = render(<QualityKpis t={t} onDetails={() => {}} metrics={[{ id: 'records', state: 'ready', value: 1,
    unit: 'records', points: [], records: [] }]} />)
  expect(container.textContent).toBe('检验记录数1')
})
it('点击顶部统计卡片打开对应明细', async () => {
  render(<QualityCenter t={t} source={async () => snapshot} />)
  fireEvent.click(screen.getByRole('tab', { name: '质量分析' }))
  const card = await screen.findByRole('button', { name: '检验记录数 · 查看明细' })
  await waitFor(() => { expect(card.hasAttribute('disabled')).toBe(false) })
  fireEvent.click(within(card).getByText('23'))
  const dialog = within(await screen.findByRole('dialog', { name: '检验记录数' }))
  expect(dialog.getByText('当前结果总数')).toBeTruthy()
  expect(dialog.getByText('23')).toBeTruthy()
})
it('质量读取受限时顶部统计卡片不可操作', async () => {
  render(<QualityCenter t={t} source={async () => ({ ...snapshot, inspections: { state: 'denied' } })} />)
  fireEvent.click(screen.getByRole('tab', { name: '质量分析' }))
  const card = await screen.findByRole('button', { name: '检验记录数 · 查看明细' })
  await waitFor(() => { expect(within(card).getByText('权限受限')).toBeTruthy() })
  expect(card.hasAttribute('disabled')).toBe(true)
})
it('有权限的数据正常显示，受限和未接入指标不冒充零；期间可切换且重新进入页面会自动加载', async () => {
  const source = vi.fn(async () => snapshot)
  const view = render(<QualityCenter t={t} source={source} />)
  fireEvent.click(screen.getByRole('tab', { name: '质量分析' }))
  await screen.findByRole('img', { name: '检验数量趋势' })
  expect(screen.getAllByText('权限受限').length).toBeGreaterThan(0)
  expect(screen.getAllByText('待接入')).toHaveLength(2)
  expect(screen.getByRole('heading', { name: '到期／逾期 CAPA' })).toBeTruthy()
  expect(screen.getByRole('heading', { name: '让步接收批次' })).toBeTruthy()
  expect(screen.getByRole('combobox', { name: '趋势统计期间' })).toHaveProperty('value', 'six-months')
  fireEvent.change(screen.getByRole('combobox'), { target: { value: 'year' } })
  expect(screen.getByRole('combobox')).toHaveProperty('value', 'year')
  expect(screen.queryByRole('heading', { name: '质量工作台' })).toBeNull()
  expect(screen.queryByRole('button', { name: '刷新' })).toBeNull()
  view.unmount()
  render(<QualityCenter t={t} source={source} />)
  await waitFor(() => { expect(source).toHaveBeenCalledTimes(2) })
})
it('明细展示准确总数、完整列表分页及中文结论，排序先于分页', async () => {
  render(<QualityCenter t={t} source={async () => snapshot} />)
  fireEvent.click(screen.getByRole('tab', { name: '质量分析' }))
  const open = await screen.findByRole('button', { name: '检验结论分布 · 查看明细' })
  await waitFor(() => { expect(open.hasAttribute('disabled')).toBe(false) })
  fireEvent.click(open)
  const dialog = within(await screen.findByRole('dialog', { name: '检验结论分布' }))
  expect(dialog.getByText('当前结果总数')).toBeTruthy()
  expect(dialog.getByText('23')).toBeTruthy()
  expect(dialog.getAllByText('不合格')).toHaveLength(20)
  fireEvent.click(dialog.getByRole('button', { name: '编码' }))
  expect(dialog.getByText('INSP-01')).toBeTruthy()
  fireEvent.click(dialog.getByRole('button', { name: '转到第 2 页' }))
  expect(dialog.getAllByText('不合格')).toHaveLength(3)
  expect(dialog.getByText('INSP-23')).toBeTruthy()
})
it('质量工作台提供业务流程视图并加载对应岗位图谱', async () => {
  render(<QualityCenter t={t} source={async () => snapshot} />)
  fireEvent.click(screen.getByRole('tab', { name: '业务流程' }))
  expect((await screen.findByTestId('role-business-flow')).textContent).toBe('quality')
})

it('我的工作台只展示个人质量待办，质量分析独立承载统计与图表，不再重复控件', async () => {
  render(<QualityCenter t={t} source={async () => snapshot} />)
  expect(await screen.findByRole('heading', { name: '我的质量待办' })).toBeTruthy()
  expect(screen.queryByRole('button', { name: '检验记录数 · 查看明细' })).toBeNull()
  expect(screen.queryByRole('combobox', { name: '趋势统计期间' })).toBeNull()
  expect(screen.queryByRole('img', { name: '检验数量趋势' })).toBeNull()
  fireEvent.click(screen.getByRole('tab', { name: '质量分析' }))
  expect(await screen.findByRole('img', { name: '检验数量趋势' })).toBeTruthy()
  expect(screen.getByRole('button', { name: '检验记录数 · 查看明细' })).toBeTruthy()
  expect(screen.getByRole('combobox', { name: '趋势统计期间' })).toBeTruthy()
  expect(screen.queryByRole('heading', { name: '我的质量待办' })).toBeNull()
})
it('质量中心四个页签可切换，检验记录每页十条并可搜索', async () => {
  render(<QualityCenter t={t} source={async () => snapshot} />)
  fireEvent.click(screen.getByRole('tab', { name: '检验与任务' }))
  await waitFor(() => { expect(screen.getAllByRole('button', { name: /INSP-/ })).toHaveLength(10) })
  expect(screen.getByText('第 1 / 3 页 · 每页最多 10 条')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '下一页' }))
  fireEvent.click(screen.getByRole('button', { name: '下一页' }))
  expect(screen.getAllByRole('button', { name: /INSP-/ })).toHaveLength(3)
  fireEvent.change(screen.getByLabelText('搜索检验记录'), { target: { value: 'INSP-23' } })
  expect(screen.getAllByRole('button', { name: /INSP-/ })).toHaveLength(1)
  fireEvent.click(screen.getByRole('tab', { name: '检验计划' }))
  expect(screen.getByText('暂无符合条件的记录。')).toBeTruthy()
  fireEvent.click(screen.getByRole('tab', { name: '检验任务' }))
  expect(screen.getByRole('heading', { name: '检验任务 · 接口待接入（C/B）' })).toBeTruthy()
  expect(screen.getByText(/响应字段、资源枚举与逐行字段尚未确认/)).toBeTruthy()
  expect(screen.getByText(/未确认前不显示数量与写入口/)).toBeTruthy()
})
it('不合格与异常页签区分权限拒绝与真实空集合，闭环页签提供 CAPA 与放行说明面板', async () => {
  render(<QualityCenter t={t} source={async () => snapshot} />)
  fireEvent.click(screen.getByRole('tab', { name: '不合格与异常' }))
  await waitFor(() => { expect(screen.getByRole('alert').textContent).toContain('当前账号没有该业务数据的读取权限') })
  fireEvent.click(screen.getByRole('tab', { name: '质量异常' }))
  await waitFor(() => { expect(screen.getByText('暂无符合条件的记录。')).toBeTruthy() })
  fireEvent.click(screen.getByRole('tab', { name: '闭环与追溯' }))
  expect(screen.getByRole('tab', { name: '到货批次关联' })).toBeTruthy()
  expect(screen.getByRole('heading', { name: '到货批次关联' })).toBeTruthy()
  fireEvent.click(screen.getByRole('tab', { name: 'CAPA 与放行' }))
  expect(screen.getByRole('heading', { name: 'CAPA / 批次放行 · 接口待接入（C）' })).toBeTruthy()
  expect(screen.getByText(/CAPA 查询计划字段/)).toBeTruthy()
  expect(screen.getByText(/批次质量状态计划字段/)).toBeTruthy()
  expect(screen.getByText(/不能据此推断放行状态/)).toBeTruthy()
  expect(screen.getByText(/qa_capa_actions \/ qwh_lots/)).toBeTruthy()
})
it('质量助手会带入当前选中对象与字段上下文', async () => {
  const ask = vi.fn()
  render(<QualityCenter t={t} source={async () => snapshot} onAskAssistant={ask} />)
  fireEvent.click(screen.getByRole('tab', { name: '检验与任务' }))
  await screen.findByRole('heading', { name: '检验记录' })
  fireEvent.click(screen.getByText('更多信息与帮助'))
  fireEvent.click(await screen.findByRole('button', { name: '汇总这项检验的关键信息' }))
  expect(ask).toHaveBeenCalledTimes(1)
  expect(ask.mock.calls[0]?.[0]).toContain('INSP-01')
  expect(ask.mock.calls[0]?.[0]).toContain('检验结论=不合格')
})
it('CAPA 页可维护质量异常整改措施，提交到现有质量异常更新接口', async () => {
  const withException: QualitySnapshot = {
    ...snapshot,
    'quality-exceptions': { state: 'ready', rows: [
      { id: 301, code: 'EXC-1', title: '来料异常跟进', handler_user_id: 7, status: 'open',
        description: '批次异常', correction_action: '先隔离' },
    ] },
  }
  const write = vi.fn(async () => undefined)
  render(<QualityCenter t={t} source={async () => withException} write={write} />)
  fireEvent.click(await screen.findByRole('tab', { name: '闭环与追溯' }))
  fireEvent.click(screen.getByRole('tab', { name: 'CAPA 与放行' }))
  expect(screen.getByRole('heading', { name: '整改措施维护（质量异常）' })).toBeTruthy()
  fireEvent.click(await screen.findByRole('button', { name: '维护整改措施' }))
  const dialog = within(await screen.findByRole('dialog', { name: /更新异常进展/ }))
  expect(dialog.getByLabelText<HTMLTextAreaElement>(/纠正措施/).value).toBe('先隔离')
  fireEvent.change(dialog.getByLabelText(/预防措施/), { target: { value: '增加来料抽检' } })
  fireEvent.click(dialog.getByRole('button', { name: '下一步：确认提交' }))
  fireEvent.click(dialog.getByRole('button', { name: '确认更新' }))
  expect(await dialog.findByText('提交成功')).toBeTruthy()
  expect(write).toHaveBeenCalledWith('/api/v1/apps/shaoshi/quality-exceptions/301', 'PUT',
    expect.objectContaining({ title: '来料异常跟进', correction_action: '先隔离', preventive_action: '增加来料抽检' }))
})

it('质量工作台默认展示当前员工负责和检验的个人待办，排除他人记录', async () => {
  const dueDeadline = new Date(Date.now() + 2 * 86_400_000).toISOString()
  const personal: QualitySnapshot = {
    ...snapshot,
    inspections: { state: 'ready', rows: [
      { id: 101, code: 'INSP-ME', inspector_user_id: 7, status: 'pending', conclusion: 'pending',
        inspected_qty: 10, defective_qty: 0, created_at: '2026-12-18T02:00:00Z' },
      { id: 102, code: 'INSP-OTHER', inspector_user_id: 8, status: 'pending', conclusion: 'pending' },
    ] },
    'ncm-orders': { state: 'ready', rows: [
      { id: 201, code: 'NCM-MINE', handler_user_id: 7, status: 'open', severity: 'major',
        deadline: '2000-01-01T00:00:00Z', defect_description: '尺寸超差' },
      { id: 202, code: 'NCM-OTHER', handler_user_id: 8, status: 'open', deadline: '2000-01-01T00:00:00Z' },
    ] },
    'quality-exceptions': { state: 'ready', rows: [
      { id: 301, code: 'EXC-MINE', title: '来料异常跟进', handler_user_id: 7, status: 'open',
        severity: 'major', deadline: dueDeadline, description: '批次异常' },
      { id: 302, code: 'EXC-ESC', title: '升级处理异常', handler_user_id: 8, escalated_to: 7, status: 'open',
        severity: 'minor', deadline: dueDeadline },
      { id: 303, code: 'EXC-CLOSED', handler_user_id: 7, status: 'closed', deadline: '2000-01-01T00:00:00Z' },
    ] },
  }
  const ask = vi.fn()
  render(<QualityCenter t={t} source={async () => personal} onAskAssistant={ask} />)
  const allKpi = await screen.findByRole('button', { name: /我的待处理/ })
  expect(allKpi.textContent).toContain('我的待处理4 项已逾期 1 项 · 七日内到期 2 项')
  expect(screen.getByRole('button', { name: /^待我检验/ })).toBeTruthy()
  expect(screen.getByText('已逾期 · 1')).toBeTruthy()
  expect(screen.getByText('七日内到期 · 2')).toBeTruthy()
  expect(screen.getByText('待处理 · 1')).toBeTruthy()
  expect(screen.getAllByText('NCM-MINE').length).toBeGreaterThan(0)
  expect(screen.getByText('INSP-ME')).toBeTruthy()
  expect(screen.getByText('来料异常跟进')).toBeTruthy()
  expect(screen.getByText('升级处理异常')).toBeTruthy()
  expect(screen.queryByText('INSP-OTHER')).toBeNull()
  expect(screen.queryByText('NCM-OTHER')).toBeNull()
  expect(screen.queryByText('EXC-CLOSED')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: '汇总我负责的这项不合格处置进展' }))
  expect(ask).toHaveBeenCalledTimes(1)
  expect(ask.mock.calls[0]?.[0]).toContain('NCM-MINE')
  expect(ask.mock.calls[0]?.[0]).toContain('待办类型：待我处理')
  fireEvent.click(screen.getByRole('button', { name: /^待我处理异常/ }))
  expect(screen.queryByText('NCM-MINE')).toBeNull()
  expect(screen.getAllByText('来料异常跟进').length).toBeGreaterThan(0)
  expect(screen.getAllByText('升级处理异常').length).toBeGreaterThan(0)
})
it('我的质量待办支持关键词搜索与只看逾期和临期', async () => {
  const personal: QualitySnapshot = {
    ...snapshot,
    inspections: { state: 'ready', rows: [
      { id: 101, code: 'INSP-ME', inspector_user_id: 7, status: 'pending', conclusion: 'pending',
        inspected_qty: 10, defective_qty: 0, created_at: '2026-12-18T02:00:00Z' },
    ] },
    'ncm-orders': { state: 'ready', rows: [
      { id: 201, code: 'NCM-MINE', handler_user_id: 7, status: 'open', severity: 'major',
        deadline: '2000-01-01T00:00:00Z', defect_description: '尺寸超差' },
    ] },
    'quality-exceptions': { state: 'ready', rows: [] },
  }
  render(<QualityCenter t={t} source={async () => personal} />)
  await screen.findByRole('heading', { name: '我的质量待办' })
  expect(screen.getByText('INSP-ME')).toBeTruthy()
  fireEvent.change(screen.getByLabelText('搜索我的质量待办'), { target: { value: 'NCM-MINE' } })
  expect(screen.getAllByText('NCM-MINE').length).toBeGreaterThan(0)
  expect(screen.queryByText('INSP-ME')).toBeNull()
  fireEvent.change(screen.getByLabelText('搜索我的质量待办'), { target: { value: '' } })
  fireEvent.click(screen.getByRole('button', { name: '只看逾期与临期' }))
  expect(screen.getAllByText('NCM-MINE').length).toBeGreaterThan(0)
  expect(screen.queryByText('INSP-ME')).toBeNull()
})
it('无法确认当前员工身份时不冒充个人待办数量', async () => {
  render(<QualityCenter t={t} source={async () => ({ ...snapshot, identity: { state: 'denied' } })} />)
  await waitFor(() => { expect(screen.getByRole('alert').textContent).toContain('无法读取当前员工身份') })
  expect(screen.queryByText('我的待处理')).toBeNull()
})
it('质量插件注册主面板与侧栏入口，渲染后把助手请求按 quality 角色转发', async () => {
  localStorage.setItem('yuanshu-active-tenant', '8')
  const request = vi.fn()
  const registered: { readonly name: string; readonly id?: string; readonly key?: string }[] = []
  let mainComponent: ((props: Record<string, never>) => ReactNode) | undefined
  const context = new Context()
  context.provide('slots', {
    inject: (_name: string, callback: () => () => void) => callback(),
    register: (options: { readonly name: string; readonly id?: string; readonly key?: string },
      component: (props: Record<string, never>) => ReactNode) => {
      registered.push(options)
      if (options.name === 'main') mainComponent = component
      return () => { const index = registered.indexOf(options); if (index >= 0) registered.splice(index, 1) }
    },
  } as never)
  context.provide('layout', {} as never)
  context.provide('yuanshuAssistant', { request } as never)
  const fiber = context.plugin({ inject: qualityPlugin.inject, apply: qualityPlugin.apply })
  try {
    await fiber.await()
    expect(registered.map(item => `${item.name}:${item.key ?? item.id}`)).toEqual([
      'main:yuanshu-quality-center', 'sidebar.panellist:yuanshu-quality-center',
    ])
    if (mainComponent === undefined) throw new Error('质量主面板组件未注册')
    const view = render(createElement(mainComponent, {}))
    const assistant = panelProps.at(-1)?.onAskAssistant
    if (assistant === undefined) throw new Error('质量主面板未传入助手回调')
    assistant('核对这项检验的关联异常')
    expect(request).toHaveBeenCalledTimes(1)
    expect(request).toHaveBeenCalledWith('核对这项检验的关联异常', 'quality')
    view.unmount()
    await fiber.dispose()
    expect(registered).toHaveLength(0)
  } finally {
    await fiber.dispose()
    await context.fiber.dispose()
    localStorage.clear()
  }
})
