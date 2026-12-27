// @vitest-environment jsdom
/** 验证悬殊分布和长分类只显示一套标签、保留全部分组与准确下钻，不依赖真实后台。 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { MaterialDistribution } from '../src/client/modules/material-center/MaterialDistribution.tsx'
import { distributionRows } from '../src/client/modules/material-center/distribution-viewmodel.ts'
import type { MaterialMetric } from '../src/client/modules/material-center/model.ts'
import { zh } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { WorkbenchT } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
const strings: Readonly<Record<string, string>> = zh
const t: WorkbenchT = key => strings[key] ?? key
const points = [1025, 24, 4, 4, 3, 2].map((value, index) => ({ label: `分组${index}`, value,
  records: [{ resource: 'materials' as const, record: { id: index } }] }))
const metric: MaterialMetric = { id: 'types', kind: 'donut', state: 'ready', points, records: [] }
afterEach(cleanup)
it('极端分布不产生外侧标签和重复图例，每组含数量占比并可下钻', () => {
  const onDetails = vi.fn()
  const { container } = render(<MaterialDistribution metric={metric} t={t} data={undefined} onDetails={onDetails} />)
  expect(screen.getByText('1,062')).toBeTruthy()
  expect(screen.getAllByRole('button')).toHaveLength(6)
  expect(container.querySelectorAll('svg text')).toHaveLength(1)
  const group = screen.getByRole('button', { name: '分组0 1,025 96.52%' })
  expect(group.getAttribute('data-chart-tip')).toContain('96.52%')
  fireEvent.click(group)
  expect(onDetails).toHaveBeenCalledWith({ ...metric, records: points[0]!.records })
})
it('横向分类不截断第九组以后的数据，不创建拥挤的纵向坐标轴', () => {
  const many = Array.from({ length: 12 }, (_, i) => ({ ...points[0]!, label: `长分类名称${i}` }))
  const { container } = render(<MaterialDistribution metric={{ ...metric, id: 'categories', kind: 'bar', points: many }}
    t={t} data={undefined} onDetails={vi.fn()} />)
  expect(screen.getAllByRole('button')).toHaveLength(12)
  expect(screen.getByRole('button', { name: /长分类名称11/u })).toBeTruthy()
  expect(container.querySelector('svg')).toBeNull()
})
it('全部真实零数据不绘制虚假完整圆环', () => {
  render(<MaterialDistribution metric={{ ...metric, points: points.map(point => ({ ...point, value: 0 })) }}
    t={t} data={undefined} onDetails={vi.fn()} />)
  expect(screen.getByText(zh['materialCenter.empty'])).toBeTruthy()
  expect(screen.queryByRole('img')).toBeNull()
})
it('几何投影保持完整分母且不修改源集合，小占比不会被取整为零', () => {
  const result = distributionRows(points)
  expect(result.total).toBe(1062)
  expect(result.rows[0]!.width).toBe(100)
  expect(result.rows.at(-1)!.percent).toBe('0.19%')
  expect(result.rows.reduce((sum, row) => sum + row.share, 0)).toBeCloseTo(100)
  expect(distributionRows([])).toEqual({ total: 0, rows: [] })
  expect(points[0]!.value).toBe(1025)
})
