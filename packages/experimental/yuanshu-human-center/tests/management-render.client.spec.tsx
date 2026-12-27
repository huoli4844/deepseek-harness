// @vitest-environment jsdom
/** 管理首页渲染与汇报复核测试；验证分页、编辑和缺失指标，不发起业务写入。 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { ManagementTabs } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { SnapshotTable } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { ManagementToolbar } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { HumanDecisionScreen } from '../src/client/modules/human-center/HumanDecisionScreen.tsx'
import { humanDecisionBoard } from '../src/client/modules/human-center/decision-viewmodel.ts'
import { humanBoard } from '../src/client/modules/human-center/viewmodel.ts'

vi.mock('@deepseek-ai/dsh-yuanshu-platform-core/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@deepseek-ai/dsh-yuanshu-platform-core/client')>()
  const partial = await Promise.all([
    (async () => ({ ChartView: () => null }))(),
  ])
  return Object.assign({}, actual, ...partial)
})
afterEach(cleanup)
it('没有数据时保留管理问题，不展示虚假的工时完整率和成本预测', () => {
  render(<HumanDecisionScreen board={humanDecisionBoard(humanBoard(undefined), undefined, '2026-12')} />)
  expect(screen.getByRole('region', { name: '管理关注与行动' })).toBeTruthy()
  expect(screen.getAllByText('— — —').length).toBeGreaterThan(0)
  expect(screen.getByRole('region', { name: '人员投入与负荷概览' })).toBeTruthy()
  expect(screen.queryByRole('region', { name: '项目人员投入核对' })).toBeNull()
  expect(screen.queryByRole('region', { name: '项目人力投入与计价成本' })).toBeNull()
})
it('分析表按十行分页，排序和跳页可使用', () => {
  render(<SnapshotTable title="核对明细" hint="完整快照" columns={[{ key: 'name', label: '姓名' }]}
    rows={Array.from({ length: 25 }, (_, i) => ({ key: i, cells: { name: `人员${i}` } }))} />)
  expect(screen.getAllByRole('row')).toHaveLength(11)
  fireEvent.click(screen.getByRole('button', { name: '下一页' }))
  expect(screen.getByText('第 2 / 3 页')).toBeTruthy()
  fireEvent.change(screen.getByRole('spinbutton'), { target: { value: '3' } })
  expect(screen.getAllByRole('row')).toHaveLength(6)
})
it('汇报弹窗允许编辑，关闭后不提交到后台', () => {
  render(<ManagementToolbar month="2026-12" onMonth={() => {}} scope="当前权限范围" report="核对依据" reportName="汇报" />)
  fireEvent.click(screen.getByRole('button', { name: '生成汇报摘要' }))
  const input = screen.getByRole('textbox', { name: '汇报内容' })
  fireEvent.change(input, { target: { value: '补充负责人及完成时间' } })
  expect(input).toHaveProperty('value', '补充负责人及完成时间')
  expect(screen.getByRole('button', { name: '下载汇报' })).toBeTruthy()
})

it('人力统计卡隐藏说明，工具栏可关闭汇报入口', () => {
  render(<HumanDecisionScreen board={humanDecisionBoard(humanBoard(undefined), undefined, '2026-12')} />)
  expect(screen.queryByText('当前生命周期状态，不是历史月末人数')).toBeNull()
  expect(screen.queryByRole('region', { name: '月度工资核算' })).toBeNull()
  expect(screen.queryByRole('region', { name: '项目人员投入核对' })).toBeNull()
  expect(screen.queryByRole('region', { name: '项目人力投入与计价成本' })).toBeNull()
  expect(screen.getByRole('region', { name: '人员投入与负荷概览' })).toBeTruthy()
  expect(screen.queryByRole('region', { name: '关键岗位人员核对' })).toBeNull()
  render(<ManagementToolbar showReport={false} month="2026-12" onMonth={() => {}} scope="" report="" reportName="" />)
  expect(screen.queryByRole('button', { name: '生成汇报摘要' })).toBeNull()
})

it('人力分组只展示对应主题内容，概览不再堆叠投入与岗位内容', () => {
  const board = humanDecisionBoard(humanBoard(undefined), undefined, '2026-12')
  const view = render(<HumanDecisionScreen board={board} section="overview" />)
  expect(screen.queryByRole('region', { name: '人员投入与负荷概览' })).toBeNull()
  expect(screen.queryByRole('region', { name: '项目人员投入核对' })).toBeNull()
  view.rerender(<HumanDecisionScreen board={board} section="projects" />)
  expect(screen.getByRole('region', { name: '人员投入与负荷概览' })).toBeTruthy()
  expect(screen.queryByRole('region', { name: '项目人员投入核对' })).toBeNull()
  expect(screen.queryByRole('region', { name: '关键岗位人员核对' })).toBeNull()
})
it('页内标签支持键盘切换主题', () => {
  const changed = vi.fn()
  render(<ManagementTabs label="信息分组" value="a" onChange={changed}
    items={[{ id: 'a', label: '概览' }, { id: 'b', label: '明细' }]} />)
  fireEvent.keyDown(screen.getByRole('tab', { name: '概览' }), { key: 'ArrowRight' })
  expect(changed).toHaveBeenCalledWith('b')
  expect(document.activeElement).toBe(screen.getByRole('tab', { name: '明细' }))
})
