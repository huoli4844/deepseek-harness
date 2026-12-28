// @vitest-environment jsdom
/** 个人中心插件界面渲染测试：资料、岗位、租户与权限展示及降级，不调用真实后台。 */
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { ProfilePanel } from '../src/client/ProfilePanel.tsx'
import { deniedProfileSnapshot, emptyProfileSnapshot, readyProfileSnapshot } from './fixtures.client.ts'

afterEach(cleanup)

it('个人中心展示资料、当前与兼任岗位、租户与权限概览，不提供切换或退出按钮', async () => {
  render(<ProfilePanel source={{ load: async () => readyProfileSnapshot() }} />)
  expect(await screen.findByText('周伟')).toBeTruthy()
  expect(screen.getByText('SH-0052')).toBeTruthy()
  expect(screen.getByText('当前岗位')).toBeTruthy()
  expect(screen.getByText('兼任岗位')).toBeTruthy()
  expect(screen.getByText('负责项目交付与风险跟踪')).toBeTruthy()
  expect(screen.getByText('兼任质量巡检')).toBeTruthy()
  expect(screen.getByText('少仕')).toBeTruthy()
  expect(screen.getByText('100')).toBeTruthy()
  expect(screen.queryByText('procurement.read')).toBeNull()
  expect(screen.queryByRole('button', { name: /切换租户|退出登录/u })).toBeNull()
})

it('个人中心缺失字段显示占位并标来源，权限受限时显示受限说明', async () => {
  const { unmount } = render(<ProfilePanel source={{ load: async () => emptyProfileSnapshot() }} />)
  expect(await screen.findAllByText('— — —')).not.toHaveLength(0)
  expect(screen.getAllByText(/A · 接口就绪 · 待抓样/u).length).toBeGreaterThan(0)
  expect(screen.getAllByText(/来源：工作台档案/u).length).toBeGreaterThan(0)
  unmount()

  render(<ProfilePanel source={{ load: async () => deniedProfileSnapshot() }} />)
  expect(await screen.findAllByText(/读取权限受限/u)).not.toHaveLength(0)
  expect(screen.queryByText('周伟')).toBeNull()
})
