// @vitest-environment jsdom
/** 验证整窗只展示智慧脑，保留沙箱隔离与宿主返回操作。 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { HangyuPanel } from '../src/client/HangyuPanel.tsx'

afterEach(cleanup)
vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})))

it('只展示智慧脑，移除外层旧入口且不读取业务数据', () => {
  render(<HangyuPanel onReturn={() => {}} renderSlot={() => null} />)
  expect(screen.getByRole('region', { name: '元枢-航宇' })).toBeTruthy()
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(screen.getAllByRole('button')).toHaveLength(1)
  const frame = screen.getByTitle('元枢智慧脑')
  expect(frame.getAttribute('src')).toBe('/yuanshu-hangyu/brain/index.html')
  expect(document.querySelector('link[rel="stylesheet"]')?.getAttribute('href'))
    .toBe('/yuanshu-hangyu/brain/brain-dispatch-tokens.css')
  expect(frame.getAttribute('sandbox')).toBe('allow-scripts allow-same-origin')
  expect(screen.queryByRole('navigation')).toBeNull()
  expect(screen.queryByText('经营分析与决策')).toBeNull()
  expect(screen.queryByText('制造运营流程')).toBeNull()
  expect(vi.mocked(fetch)).not.toHaveBeenCalled()
})

it('返回按钮通知宿主退出整窗插件页', () => {
  const onReturn = vi.fn()
  render(<HangyuPanel onReturn={onReturn} renderSlot={() => null} />)
  fireEvent.click(screen.getByRole('button', { name: '返回 DeepSeek Harness' }))
  expect(onReturn).toHaveBeenCalledOnce()
})
