// @vitest-environment jsdom
/** 资源概览组件：有数据时渲染指标与状态分布，受限或无数据时隐藏。 */
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { BusinessReadError } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { HrResourceOverview } from '../src/client/modules/human-center/HrResourceOverview.tsx'
import type { HrResourceSchema } from '../src/client/modules/human-center/hr-resource-model.ts'

const source = vi.hoisted(() => ({ fetchHrResourceOverview: vi.fn() }))
vi.mock('../src/client/modules/human-center/hr-resource-overview-source.ts', () => source)

afterEach(() => {
  cleanup()
  source.fetchHrResourceOverview.mockReset()
})

const schema: HrResourceSchema = {
  title: '候选人', description: '', statusField: 'status',
  states: ['OFFERED'], statusLabels: { OFFERED: '已发录用' },
  fields: [{ name: 'status', title: '状态', type: 'string', widget: 'select', enumLabels: {} }],
}

it('展示资源概览指标与状态分布', async () => {
  source.fetchHrResourceOverview.mockResolvedValue({
    metrics: [{ key: 'total', value: 0 }, { key: 'cycle_days', value: null }],
    stages: [{ status: 'OFFERED', count: 2 }],
  })
  render(<HrResourceOverview resource="candidates" schema={schema} />)
  expect(await screen.findByRole('region', { name: '资源概览' })).toBeTruthy()
  expect(screen.getByText('记录总数')).toBeTruthy()
  expect(screen.getByText('招聘周期（天）')).toBeTruthy()
  expect(screen.getByText('—')).toBeTruthy()
  expect(screen.getByText('已发录用')).toBeTruthy()
  expect(screen.getByText('2')).toBeTruthy()
})

it('概览接口未授权或返回空数据时不渲染概览区块', async () => {
  source.fetchHrResourceOverview.mockRejectedValueOnce(new BusinessReadError(403))
  const first = render(<HrResourceOverview resource="members" schema={schema} />)
  await waitFor(() => { expect(source.fetchHrResourceOverview).toHaveBeenCalledTimes(1) })
  expect(screen.queryByRole('region', { name: '资源概览' })).toBeNull()
  first.unmount()
  source.fetchHrResourceOverview.mockResolvedValueOnce({ metrics: [], stages: [] })
  render(<HrResourceOverview resource="contracts" schema={schema} />)
  await waitFor(() => { expect(source.fetchHrResourceOverview).toHaveBeenCalledTimes(2) })
  expect(screen.queryByRole('region', { name: '资源概览' })).toBeNull()
})
