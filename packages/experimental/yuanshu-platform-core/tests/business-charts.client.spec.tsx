// @vitest-environment jsdom
/** 验证固定图表目录能通过 A2UI v1.0 创建界面。 */
import { render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { BusinessA2uiChart } from '../../yuanshu-doclib/src/client/charts/catalog.tsx'

vi.mock('../../yuanshu-doclib/src/client/charts/ChartView.tsx', () => ({ ChartView: ({ spec }: { spec: { title: string } }) =>
  <div role="img" aria-label={spec.title} /> }))

it('受控折线图经 A2UI 目录渲染', async () => {
  render(<BusinessA2uiChart spec={{ kind: 'line', title: '月度收入',
    data: { labels: ['一月'], series: [{ name: '收入', values: [100] }] } }} />)
  expect(await screen.findByRole('img', { name: '月度收入' })).toBeTruthy()
})
