// @vitest-environment jsdom
/** 岗位工作台内容页：真实投影与空状态渲染冒烟。 */
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { OperatorWorkbench } from '../src/client/operator/index.ts'
import { zh } from '../src/client/core/locales/locales.ts'
import { EMPTY_PROJECTIONS, type ProjectionSource } from '../src/client/operator/source.ts'

afterEach(() => { cleanup() })
const t = ((key: string) => zh[key as keyof typeof zh] ?? key) as never

it('空投影显示空状态，不出现演示经营数据和模拟 AI 入口', async () => {
  const source: ProjectionSource = { load: vi.fn().mockResolvedValue(EMPTY_PROJECTIONS) }
  const { rerender } = render(<OperatorWorkbench t={t} screen="overview" onNavigate={vi.fn()} source={source} />)
  expect(await screen.findByText('此处暂无已确认的数据。')).toBeDefined()
  expect(screen.queryByText('¥ 405 万')).toBeNull()
  rerender(<OperatorWorkbench t={t} screen="decisions" onNavigate={vi.fn()} source={source} />)
  expect(screen.queryByText('关键设备到货延迟风险')).toBeNull()
  expect(screen.queryByRole('button', { name: /AI 过程推理/u })).toBeNull()
})

it('真实项目只显示名称，缺少的阶段和进度不使用模拟值', async () => {
  const source: ProjectionSource = {
    load: vi.fn().mockResolvedValue({
      ...EMPTY_PROJECTIONS,
      projects: [{ title: '项目甲', detail: '' }],
    }),
  }
  render(<OperatorWorkbench t={t} screen="projects" onNavigate={vi.fn()} source={source} />)
  expect((await screen.findAllByText('项目甲')).length).toBeGreaterThan(0)
  expect(screen.queryByText('实施阶段')).toBeNull()
  expect(screen.queryByText('62%')).toBeNull()
})

it('投影加载失败时显示错误，不回退演示快照', async () => {
  const source: ProjectionSource = { load: vi.fn().mockRejectedValue(new Error('offline')) }
  render(<OperatorWorkbench t={t} screen="overview" onNavigate={vi.fn()} source={source} />)
  expect(await screen.findByRole('alert')).toBeDefined()
  expect(screen.queryByText('¥ 405 万')).toBeNull()
})
