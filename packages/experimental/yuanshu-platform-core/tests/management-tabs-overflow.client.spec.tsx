// @vitest-environment jsdom
/** 管理页签溢出滚动回归：仅在发生横向溢出时显示滚动按钮，点击后更新滚动位置。 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { ManagementTabs } from '../src/client/shared/management/ManagementTabs.tsx'

const ITEMS = [
  { id: 'a', label: '第一个' }, { id: 'b', label: '第二个' }, { id: 'c', label: '第三个' }, { id: 'd', label: '第四个' },
]

afterEach(() => { cleanup() })

it('无横向溢出时不显示滚动按钮，选择标签仍切换值', () => {
  const onChange = vi.fn()
  render(<ManagementTabs label="测试标签" items={ITEMS} value="a" onChange={onChange} variant="segmented" />)
  expect(screen.queryByRole('button', { name: '向左滚动测试标签' })).toBeNull()
  expect(screen.queryByRole('button', { name: '向右滚动测试标签' })).toBeNull()
  fireEvent.click(screen.getByRole('tab', { name: '第三个' }))
  expect(onChange).toHaveBeenCalledWith('c')
})

it('横向溢出时显示向右滚动按钮，点击后滚动并出现向左按钮', async () => {
  const onChange = vi.fn()
  render(<ManagementTabs label="测试标签" items={ITEMS} value="a" onChange={onChange} />)
  const list = screen.getByRole('tablist', { name: '测试标签' })
  let scrollLeft = 0
  Object.defineProperties(list, {
    clientWidth: { configurable: true, value: 200 },
    scrollWidth: { configurable: true, value: 600 },
    scrollLeft: { configurable: true, get: () => scrollLeft, set: (value: number) => { scrollLeft = value } },
  })
  fireEvent(window, new Event('resize'))
  const right = await screen.findByRole('button', { name: '向右滚动测试标签' })
  expect(screen.queryByRole('button', { name: '向左滚动测试标签' })).toBeNull()
  fireEvent.click(right)
  expect(scrollLeft).toBeGreaterThan(0)
  expect(await screen.findByRole('button', { name: '向左滚动测试标签' })).toBeTruthy()
})
