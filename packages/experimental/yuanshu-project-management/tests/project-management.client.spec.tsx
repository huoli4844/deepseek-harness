// @vitest-environment jsdom
/** 概览冒烟确认紧凑业务文案、缺失值和任务入口，不依赖真实服务。 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { ProjectOverviewScreen } from '../src/client/modules/platform-home/ProjectManagementScreens.tsx'
import { managementOverview } from '../src/client/modules/platform-home/project-management-viewmodel.ts'

afterEach(cleanup)
it('显示项目目标与真实状态，不伪造财务指标，并能进入风险专题', () => {
  const onTabChange = vi.fn()
  const view = managementOverview({ code: 'P001', name: '项目甲', stage: 'design', status: 'active' }, {
    dictionaries: { shaoshi_status_59: { active: '进行中' }, shaoshi_stage: { design: '设计' } },
    data: { project: { goals: '完成样机验证', scope: '样机研制' } },
  })
  render(<ProjectOverviewScreen view={view} onTabChange={onTabChange} />)
  expect(screen.getByText('完成样机验证')).toBeTruthy()
  expect(screen.getByText('进行中')).toBeTruthy()
  expect(screen.getAllByText('明细暂未提供 · 项目档案').length).toBeGreaterThan(0)
  expect(screen.queryByText('待提供数据')).toBeNull()
  expect(screen.queryByText('¥0')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: '检查风险与变更影响' }))
  expect(onTabChange).toHaveBeenCalledWith('governance')
})
