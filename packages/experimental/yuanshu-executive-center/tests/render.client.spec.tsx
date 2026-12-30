// @vitest-environment jsdom
/** 经营工作台界面渲染测试：页签、筛选、跳转、助手与占位符，不调用真实后台。 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { Panel } from '../src/client/Panel.tsx'
import type { ExecutiveSnapshot, ExecutiveSource } from '../src/client/model.ts'
import { deniedSnapshot, emptySnapshot, readySnapshot } from './fixtures.client.ts'

vi.mock('@deepseek-ai/dsh-yuanshu-platform-core/client', () => ({
  RoleBusinessFlow: ({ role }: { readonly role: string }) => <div data-testid="role-business-flow">{role}</div>,
}))

afterEach(cleanup)

function sourceOf(snapshot: ExecutiveSnapshot): ExecutiveSource {
  return { load: async () => snapshot }
}

it('工作台默认展示我的工作台，支持决策筛选与驾驶舱占位展示', async () => {
  const onOpenWorkbench = vi.fn(() => true)
  const onAskAssistant = vi.fn()
  render(<Panel source={sourceOf(readySnapshot())} onOpenWorkbench={onOpenWorkbench} onAskAssistant={onAskAssistant} />)
  expect(await screen.findByRole('tab', { name: '经营驾驶舱' })).toBeTruthy()
  expect(screen.getByRole('heading', { name: '岗位与范围' })).toBeTruthy()
  expect(screen.getByText('总经理')).toBeTruthy()
  expect(screen.getByText(/范围类型 company/u)).toBeTruthy()
  expect(screen.getByText('今日待办')).toBeTruthy()
  expect(screen.getAllByText('PO-2026-018 交付延期可能影响样件验证').length).toBeGreaterThan(0)

  const filter = screen.getByLabelText('筛选决策事项')
  fireEvent.change(filter, { target: { value: '预算' } })
  expect(screen.queryByText('PO-2026-018 交付延期可能影响样件验证')).toBeNull()
  expect(screen.getAllByText('PRJ-2026-007 项目预算超支').length).toBeGreaterThan(0)
  fireEvent.change(filter, { target: { value: '不存在' } })
  expect(screen.getByText('没有匹配当前筛选的决策事项。')).toBeTruthy()

  fireEvent.click(screen.getByRole('tab', { name: '经营驾驶舱' }))
  expect(await screen.findByRole('heading', { name: '项目运营' })).toBeTruthy()
  expect(screen.getAllByText('6 个').length).toBeGreaterThan(0)
  expect(screen.getAllByText('620,000 元').length).toBeGreaterThan(0)
  expect(screen.getAllByText('来源：财务项目组合汇总').length).toBeGreaterThan(0)
  expect(screen.getAllByText('dashboards/{domain} 业务域看板').length).toBeGreaterThan(0)
  expect(screen.getByText('更多信息与帮助 · 待接入指标（B / C 类）')).toBeTruthy()
  expect(screen.getAllByText('B · 字段待定').length).toBeGreaterThan(0)
  expect(screen.getAllByText('C · 待接入').length).toBeGreaterThan(0)
})

it('经营工作台提供业务流程视图，经营数据读取失败时仍可查看', async () => {
  render(<Panel source={{ load: async () => { throw new Error('offline') } }} />)
  fireEvent.click(await screen.findByRole('tab', { name: '业务流程' }))
  expect((await screen.findByTestId('role-business-flow')).textContent).toBe('executive')
})

it('经营总览可跳转业务工作台，专题下钻与报告助手回调生效', async () => {
  const onOpenWorkbench = vi.fn(() => true)
  const onAskAssistant = vi.fn()
  render(<Panel source={sourceOf(readySnapshot())} onOpenWorkbench={onOpenWorkbench} onAskAssistant={onAskAssistant} />)
  await screen.findByRole('tab', { name: '经营总览' })

  fireEvent.click(screen.getByRole('tab', { name: '经营总览' }))
  expect(await screen.findByRole('heading', { name: '业务域总览' })).toBeTruthy()
  expect(screen.getAllByText('B · 字段待定').length).toBeGreaterThan(0)
  fireEvent.click(screen.getByRole('button', { name: '打开采购工作台' }))
  expect(onOpenWorkbench).toHaveBeenCalledWith('yuanshu-procurement-center')

  fireEvent.click(screen.getByRole('tab', { name: '风险与协同' }))
  expect(await screen.findByText('采购交付延期')).toBeTruthy()
  expect(screen.getByText('R-001')).toBeTruthy()
  expect(screen.getByText('确认备选供应商计划')).toBeTruthy()
  fireEvent.click(screen.getByRole('tab', { name: '待决策事项' }))
  expect(screen.getAllByText('PRJ-2026-007 项目预算超支').length).toBeGreaterThan(0)
  fireEvent.click(screen.getByRole('tab', { name: '待审批任务' }))
  expect(screen.getByText(/不提供审批按钮/u)).toBeTruthy()
  expect(await screen.findByText('采购付款审批')).toBeTruthy()
  expect(screen.getByText('财务复核')).toBeTruthy()

  fireEvent.click(screen.getByRole('tab', { name: '专题下钻' }))
  expect(await screen.findByRole('heading', { name: '专题下钻' })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '打开质量工作台' }))
  expect(onOpenWorkbench).toHaveBeenCalledWith('yuanshu-quality-center')

  fireEvent.click(screen.getByRole('tab', { name: '经营报告' }))
  expect(await screen.findByRole('heading', { name: '报告模板' })).toBeTruthy()
  expect(screen.getAllByText('C · 待接入').length).toBeGreaterThan(0)
  fireEvent.click(screen.getByRole('button', { name: '请助手生成月度经营摘要' }))
  expect(onAskAssistant).toHaveBeenCalledTimes(1)
  expect(onAskAssistant.mock.calls[0]?.[0]).toContain('待接入')
  expect(onAskAssistant.mock.calls[0]?.[0]).toContain('月度经营摘要')
})

it('目标工作台未注册时显示跳转失败说明而不是抛出异常', async () => {
  render(<Panel source={sourceOf(readySnapshot())} onOpenWorkbench={() => false} />)
  await screen.findByRole('tab', { name: '经营总览' })
  fireEvent.click(screen.getByRole('tab', { name: '经营总览' }))
  fireEvent.click(await screen.findByRole('button', { name: '打开财务工作台' }))
  expect(await screen.findByText(/未能打开财务工作台/u)).toBeTruthy()
})

it('权限受限时显示受限说明且不显示伪造数值', async () => {
  render(<Panel source={sourceOf(deniedSnapshot())} />)
  expect(await screen.findAllByText(/读取权限受限/u)).not.toHaveLength(0)
  expect(screen.queryByText('0')).toBeNull()
  expect(screen.getByRole('heading', { name: '岗位与范围' })).toBeTruthy()
})

it('我的工作台提供经营快捷入口，可直接切换到经营总览', async () => {
  render(<Panel source={sourceOf(readySnapshot())} />)
  await screen.findByRole('tab', { name: '经营驾驶舱' })
  expect(screen.getByRole('heading', { name: '岗位与范围' })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '经营总览' }))
  expect(await screen.findByRole('heading', { name: '业务域总览' })).toBeTruthy()
  expect(screen.getByRole('tab', { name: '经营总览' }).getAttribute('aria-selected')).toBe('true')
})

it('来源就绪但无数据时显示占位符、状态标签与来源', async () => {
  render(<Panel source={sourceOf(emptySnapshot())} />)
  await screen.findByRole('tab', { name: '经营驾驶舱' })
  expect(screen.getAllByText('— — —').length).toBeGreaterThan(0)
  expect(screen.getAllByText('A · 接口就绪 · 待抓样').length).toBeGreaterThan(0)
  expect(screen.getAllByText('来源：岗位简报').length).toBeGreaterThan(0)
  fireEvent.click(screen.getByRole('tab', { name: '经营驾驶舱' }))
  expect(await screen.findByRole('heading', { name: '项目运营' })).toBeTruthy()
  expect(screen.getByText('更多信息与帮助 · 待接入指标（B / C 类）')).toBeTruthy()
  expect(screen.getAllByText('B · 字段待定').length).toBeGreaterThan(0)
  expect(screen.getAllByText('C · 待接入').length).toBeGreaterThan(0)
})
