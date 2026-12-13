// @vitest-environment jsdom
/** 人力中心空态渲染：缺少后台概览时保留卡片、图表说明和事件区域。 */
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { HumanScreen } from '../src/client/modules/human-center/HumanScreen.tsx'
import { humanBoard } from '../src/client/modules/human-center/viewmodel.ts'

vi.mock('../src/client/charts/ChartView.tsx', () => ({ ChartView: () => null }))

afterEach(cleanup)

it('没有数据时显示十二张占位卡和明确的图表空态', () => {
  render(<HumanScreen board={humanBoard(undefined)} records={[]} loading={false}
    recordsLoading={false} error={false} />)
  expect(screen.getAllByText('—')).toHaveLength(12)
  expect(screen.getByText('暂无可展示的员工状态数据')).toBeTruthy()
  expect(screen.getByText('暂无可展示的入职日期数据')).toBeTruthy()
  expect(screen.getByText('暂无生命周期变更记录')).toBeTruthy()
  expect(screen.getByText('暂无可展示的单据统计')).toBeTruthy()
})
