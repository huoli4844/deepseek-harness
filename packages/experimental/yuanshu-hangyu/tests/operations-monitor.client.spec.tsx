// @vitest-environment jsdom
/** 验证统一运营监控入口：单入口切换工作台与大屏，并保留工作台上下文。 */

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
vi.mock('@deepseek-ai/dsh-yuanshu-platform-core/client', async () => ({
  ...(await import('../../yuanshu-platform-core/src/client/shared/locale-context.tsx')),
}))
import { OperationsMonitorCenter } from '../src/client/operations-monitor/OperationsMonitorCenter.tsx'
import { TestLocaleScope } from './locale-scope.tsx'

afterEach(cleanup)

it('默认进入运营工作台，切换态势大屏后保留工作台选中与状态', async () => {
  render(<TestLocaleScope><OperationsMonitorCenter onReturn={() => {}} /></TestLocaleScope>)
  expect(await screen.findByRole('region', { name: '今日运营概览' })).toBeDefined()
  expect(screen.queryByTitle('元枢智慧脑')).toBeNull()

  fireEvent.click(screen.getByRole('button', { name: /HY-018.*精密支承组件/u }))
  expect(screen.getByRole('heading', { name: 'HY-018 · 精密支承组件' })).toBeDefined()

  const modeGroup = screen.getByRole('group', { name: '监控模式' })
  fireEvent.click(within(modeGroup).getByRole('button', { name: '态势大屏' }))
  expect(screen.getByTitle('元枢智慧脑')).toBeDefined()

  fireEvent.click(within(screen.getByRole('group', { name: '监控模式' })).getByRole('button', { name: '运营工作台' }))
  expect(screen.getByRole('heading', { name: 'HY-018 · 精密支承组件' })).toBeDefined()
  expect(screen.getByRole('group', { name: '监控模式' }).parentElement?.tagName).toBe('HEADER')
})
