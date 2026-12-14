// @vitest-environment jsdom
/** 验证整窗只展示智慧脑，保留沙箱隔离与宿主返回操作。 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
vi.mock('@deepseek-ai/dsh-yuanshu-platform-core/client', () => ({ isHangyuTenant: () => false }))
import { HangyuPanel } from '../src/client/HangyuPanel.tsx'
import { apply } from '../src/client/index.ts'

afterEach(() => { cleanup(); localStorage.clear() })
vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})))

it('非航宇租户不注册运营监控中心', () => {
  localStorage.clear()
  expect(() => { apply({} as Context) }).not.toThrow()
})

it('只展示智慧脑，移除外层旧入口且不读取业务数据', () => {
  render(<HangyuPanel onReturn={() => {}} renderSlot={() => null} />)
  expect(screen.getByRole('region', { name: '运营监控中心' })).toBeTruthy()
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

it('目标导航在内页加载完成后发送，风控定位使用固定目标', () => {
  const useDestination = <Selected,>(select: (value: string | undefined) => Selected): Selected => select('risk:1')
  render(<HangyuPanel onReturn={() => {}} renderSlot={() => null} useDestination={useDestination} />)
  const frame = screen.getByTitle<HTMLIFrameElement>('元枢智慧脑')
  if (!frame.contentWindow) throw new Error('内页未加载')
  const send = vi.spyOn(frame.contentWindow, 'postMessage')
  fireEvent.load(frame)
  expect(send).toHaveBeenCalledWith({ type: 'yuanshu-operations-page', target: 'risk' }, window.location.origin)
})
