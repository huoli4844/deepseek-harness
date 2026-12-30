// @vitest-environment jsdom
/** 设备工时页签验证：按项目读取真实记录、展示正式字段并区分空列表与筛选无结果。 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { zh } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { ProjectEquipmentHoursPanel } from '../src/client/modules/platform-home/ProjectEquipmentHoursPanel.tsx'

afterEach(() => { cleanup(); vi.unstubAllGlobals(); localStorage.clear() })

const t = ((key: string, params?: Record<string, string>) => {
  const template = zh[key as keyof typeof zh] ?? key
  return params === undefined ? template : template.replace(/\{(\w+)\}/gu, (match: string, name: string) => params[name] ?? match)
}) as never

const projects = [
  { code: 'A', name: '项目甲', stage: 'execution', status: 'active' },
  { code: 'B', name: '项目乙', stage: 'design', status: 'active' },
]

function seedSession(): void {
  localStorage.setItem('workbench-client-token', 'employee')
  localStorage.setItem('yuanshu-active-tenant', 'shaoshi')
}

function mockFetch(items: readonly Record<string, unknown>[]) {
  const fetcher = vi.fn(async (url: string) => {
    if (url === '/yuanshu-workbench/projects/A/equipment-hours') {
      return Response.json({ code: 200, data: { items, total: items.length } })
    }
    return Response.json({ code: 200, data: { items: [], total: 0 } })
  })
  vi.stubGlobal('fetch', fetcher)
  return fetcher
}

it('按当前项目读取设备工时并展示设备、步骤、时间、分钟与原因字段', async () => {
  seedSession()
  const fetcher = mockFetch([
    {
      id: 11, equipment_id: 5, step_id: 3, start: '2026-12-20 08:00:00', end: '2026-12-20 10:30:00',
      minutes: 150, reason: '样件试产',
    },
  ])
  render(<ProjectEquipmentHoursPanel t={t} projects={projects} project={projects[0]} onSelectProject={vi.fn()} />)
  const region = await screen.findByRole('region', { name: '设备工时' })
  expect(fetcher.mock.calls.map(call => call[0])).toContain('/yuanshu-workbench/projects/A/equipment-hours')
  expect(await within(region).findByText('样件试产')).toBeTruthy()
  expect(within(region).getByText('设备标识')).toBeTruthy()
  expect(within(region).getByText('步骤标识')).toBeTruthy()
  expect(within(region).getByText('工时（分钟）')).toBeTruthy()
  expect(within(region).getByText('150')).toBeTruthy()
  expect(region.textContent).not.toMatch(/暂未开放|契约|字段待定/)

  fireEvent.change(within(region).getByLabelText('筛选当前记录'), { target: { value: '不存在' } })
  expect(await within(region).findByText('没有符合当前筛选条件的设备工时记录。')).toBeTruthy()
  fireEvent.click(within(region).getByRole('button', { name: '清除筛选' }))
  await waitFor(() => { expect(within(region).getByText('样件试产')).toBeTruthy() })
})
