// @vitest-environment jsdom
/** 报告场景的实际组件验证：分类显示图表，明细按全量排序后分页，发布不会依赖静默回退。 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import type { LocaleKeysOf } from '@deepseek-ai/dsh-client-ui-slots/client'
import { DataQueryCard } from '../src/client/modules/personal-pages/DataQueryCard.tsx'
import { zh } from '../src/client/core/locales/locales.ts'
vi.mock('../../yuanshu-doclib/src/client/charts/ChartView.tsx', () => ({ ChartView: ({ spec }: { spec: object }) =>
  <div role="img" aria-label="阶段分布">{JSON.stringify(spec)}</div> }))
const translations: Record<string, string> = zh
const t = (key: LocaleKeysOf<'yuanshu.workbench'>, params?: Readonly<Record<string, unknown>>) => Object.entries(params ?? {})
  .reduce((text, [name, value]) => text.replaceAll(`{${name}}`, String(value)), translations[key] ?? key)
afterEach(() => { cleanup(); vi.unstubAllGlobals(); localStorage.clear() })
function setup() {
  localStorage.setItem('workbench-client-token', 't'); localStorage.setItem('yuanshu-active-tenant', '3')
  const rows = Array.from({ length: 60 }, (_, i) => ({ id: i + 1, name: `项目${i + 1}`, stage: i < 45 ? 'initiation' : i < 55 ? 'execution' : 'closure' }))
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    const page = Number(new URL(url, 'http://localhost').searchParams.get('page'))
    return Response.json({ data: { total: 60, items: rows.slice((page - 1) * 50, page * 50) }, pagination: { supported: true } })
  }))
}
it('超过一页的类别计数实际渲染为ChartView，全部加载后才报告就绪', async () => {
  setup(); const ready = vi.fn()
  render(<DataQueryCard widget={{ id: 'w', type: 'data-query', path: '/api/v1/projects', view: 'bar', columns: ['stage'] }} t={t} onReady={ready} />)
  const chart = await screen.findByRole('img', { name: '阶段分布' })
  expect(chart.textContent).toContain('45,10,5')
  expect(screen.queryByRole('table')).toBeNull()
  await waitFor(() => { expect(ready).toHaveBeenLastCalledWith(true) })
})
it('明细读取完整集合后排序再分页，总数卡位于分页前', async () => {
  setup()
  render(<DataQueryCard widget={{ id: 'w', type: 'data-query', path: '/api/v1/projects', columns: ['id', 'name'] }} t={t} />)
  await screen.findByText('项目1')
  fireEvent.click(screen.getByRole('button', { name: '转到第 3 页' }))
  expect(screen.getByText('项目60')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '编号' }))
  fireEvent.click(screen.getByRole('button', { name: '编号' }))
  expect(screen.getByText('项目60')).toBeTruthy()
  expect(screen.queryByText('项目1')).toBeNull()
  expect(screen.getByText('当前结果总数').textContent).toContain('60')
})
