// @vitest-environment jsdom
/** 项目管理 SOP：核对节点完整性、切换详情和收展行为。 */
import { afterEach, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { ProjectSop } from '../src/client/modules/project-sop/ProjectSop.tsx'
import { zh } from '@deepseek-ai/dsh-yuanshu-platform-core/client'

afterEach(cleanup)
const t = ((key: keyof typeof zh) => zh[key]) as never

it('展示需求分析起始的八个标准环节与复盘节点，点击节点切换详情', () => {
  const { rerender } = render(<ProjectSop t={t} />)
  const process = screen.getByRole('region', { name: '项目管理标准流程 SOP' })
  const tabs = within(process).getAllByRole('tab')
  expect(tabs).toHaveLength(9)
  expect(tabs[0]?.getAttribute('aria-selected')).toBe('true')
  expect(tabs[0]?.textContent).toContain('需求分析')
  expect(within(process).getByRole('tabpanel').textContent).toContain('客户需求与场景清单')
  fireEvent.click(within(process).getByRole('tab', { name: /立项/ }))
  expect(within(process).getByRole('tabpanel').textContent).toContain('立项报告与预算书')
  fireEvent.click(within(process).getByRole('tab', { name: /验收/ }))
  expect(within(process).getByRole('tabpanel').textContent).toContain('验收报告')
  expect(within(process).getByRole('tabpanel').textContent).toContain('验收标准和遗留问题经客户确认')
  fireEvent.click(within(process).getByRole('tab', { name: /复盘沉淀/ }))
  expect(within(process).getByRole('tab', { name: /复盘沉淀/ }).getAttribute('aria-selected')).toBe('true')
  expect(within(process).getByRole('tab', { name: /验收/ }).getAttribute('aria-selected')).toBe('false')
  expect(within(process).getByRole('tabpanel').textContent).toContain('复盘报告')
  rerender(<ProjectSop t={t} />)
  expect(within(process).getByRole('tab', { name: /复盘沉淀/ }).getAttribute('aria-selected')).toBe('true')
})

it('收起后隐藏节点，展开后保留选中环节', () => {
  render(<ProjectSop t={t} />)
  fireEvent.click(screen.getByRole('tab', { name: /采购备料/ }))
  fireEvent.click(screen.getByRole('button', { name: '收起流程' }))
  expect(screen.queryByRole('tablist')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: '展开流程' }))
  expect(screen.getByRole('tab', { name: /采购备料/ }).getAttribute('aria-selected')).toBe('true')
})
