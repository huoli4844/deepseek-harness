// @vitest-environment jsdom
/** 插件事项列表组件测试：状态文案、截断提示与点击打开工作台回调。 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { PluginWorkItems } from '../src/client/shared/PluginWorkItems.tsx'

afterEach(cleanup)

it('按最大条数展示事项，点击事项与按钮都触发打开回调', () => {
  const onOpen = vi.fn()
  const items = Array.from({ length: 6 }, (_, index) => ({
    id: `item-${String(index)}`,
    title: `事项${String(index)}`,
    status: '待处理',
    tone: 'warn' as const,
  }))
  render(<PluginWorkItems state="ready" items={items} maxItems={5} summary="共 6 项" openLabel="打开采购工作台" onOpen={onOpen} />)
  expect(screen.getByText('共 6 项')).toBeTruthy()
  expect(screen.getAllByRole('listitem')).toHaveLength(5)
  expect(screen.getByText('其余 1 项请在对应工作台查看。')).toBeTruthy()
  fireEvent.click(screen.getAllByRole('button', { name: /事项0/u })[0]!)
  expect(onOpen).toHaveBeenCalledTimes(1)
  fireEvent.click(screen.getByRole('button', { name: '打开采购工作台' }))
  expect(onOpen).toHaveBeenCalledTimes(2)
})

it('加载、受限、失败与空状态分别显示对应说明而不是伪造零值', () => {
  const { rerender } = render(<PluginWorkItems state="loading" items={[]} openLabel="打开" />)
  expect(screen.getByRole('status').textContent).toContain('正在读取')
  rerender(<PluginWorkItems state="denied" items={[]} openLabel="打开" deniedText="无权查看采购待办" />)
  expect(screen.getByText('无权查看采购待办')).toBeTruthy()
  rerender(<PluginWorkItems state="failure" items={[]} openLabel="打开" failureText="采购待办读取失败" />)
  expect(screen.getByRole('alert').textContent).toBe('采购待办读取失败')
  rerender(<PluginWorkItems state="ready" items={[]} openLabel="打开" emptyText="当前没有采购待办" />)
  expect(screen.getByText('当前没有采购待办')).toBeTruthy()
  expect(screen.getByRole('button', { name: '打开' }).hasAttribute('disabled')).toBe(true)
})
