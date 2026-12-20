// @vitest-environment jsdom
/** SVG 业务流程图谱渲染验证：卡片图标、计数标记、选中态与高亮连线。 */
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { FlowMapView } from '../src/client/charts/FlowMapView.tsx'
import { parseChartSpec } from '../src/client/charts/model.ts'

const spec = parseChartSpec({
  kind: 'business-flow', title: '员工全生命周期', zoom: 1, render: 'svg',
  nodes: [
    { key: 'requisition', label: '入职需求', caption: '• 共 3 条', icon: 'file-add',
      x: 172, y: 88, selected: true },
    { key: 'record', label: '岗位应聘记录', caption: '• 共 5 条', icon: 'user',
      x: 522, y: 88, selected: false },
  ],
  edges: [{ key: 'submit', source: 'requisition', target: 'record', label: '关联已批准需求',
    showLabel: true, highlight: true }],
}) as Extract<ReturnType<typeof parseChartSpec>, { kind: 'business-flow' }>

afterEach(cleanup)

it('渲染带图标、计数标记、选中卡片与高亮连线的 SVG 图谱', () => {
  render(<FlowMapView spec={spec} />)
  expect(screen.getByRole('group', { name: '员工全生命周期' })).toBeTruthy()
  expect(screen.getByLabelText('入职需求').getAttribute('class')).toContain('dsh-flow-card-active')
  expect(screen.getByText('共 3 条')).toBeTruthy()
  expect(screen.getByText('关联已批准需求')).toBeTruthy()
  expect(document.querySelector('.dsh-flow-icon path')).toBeTruthy()
  expect(document.querySelector('.dsh-flow-edge-active')).toBeTruthy()
  expect(document.querySelector('.dsh-flow-label-bg-active')).toBeTruthy()
})
