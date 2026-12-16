// @vitest-environment jsdom
/** 验证侧栏入口直接装载对应原页，不依赖制造概览服务。 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { BusinessPage } from '../src/client/BusinessPage.tsx'

afterEach(cleanup)

it('业务入口更新时只更新当前面板自己的文档', () => {
  const view = render(<BusinessPage key="quality" label="质量" content={{ domain: 'quality' }} />)
  view.rerender(<BusinessPage key="energy" label="能源" content={{ domain: 'energy' }} />)
  const frame = screen.getByTitle('能源 · 运营监控仿真')
  expect(frame.getAttribute('src')).toBe('/yuanshu-hangyu/brain/index.html?business=energy')
  expect(view.container.querySelectorAll('iframe')).toHaveLength(1)
  view.unmount()
  expect(frame.isConnected).toBe(false)
})

it('两个业务入口各自持有独立监控文档', () => {
  render(<><BusinessPage label="质量与返修" content={{ domain: 'quality' }} /><BusinessPage label="能源管理" content={{ domain: 'energy' }} /></>)
  const frames = screen.getAllByTitle(/运营监控仿真/u)
  expect(frames).toHaveLength(2)
  expect(frames[0]).not.toBe(frames[1])
  expect(frames.map(frame => frame.getAttribute('src'))).toEqual([
    '/yuanshu-hangyu/brain/index.html?business=quality',
    '/yuanshu-hangyu/brain/index.html?business=energy',
  ])
})

it.each(['delivery', 'capacity', 'quality', 'equipment', 'energy'] as const)('%s 首屏加载对应监控分页', (domain) => {
  render(<BusinessPage label="航宇业务" content={{ domain }} />)
  const frame = screen.getByTitle('航宇业务 · 运营监控仿真')
  expect(frame.getAttribute('src')).toBe(`/yuanshu-hangyu/brain/index.html?business=${domain}`)
  expect(frame.getAttribute('sandbox')).toBe('allow-scripts allow-same-origin')
  expect(screen.queryByRole('button')).toBeNull()
})

it('经营与交付加载完成后接收运行面板的目标定位并清除待办目标', () => {
  const consumed = vi.fn()
  const useDestination = <Selected,>(select: (value: string | undefined) => Selected): Selected => select('risk:1')
  render(<BusinessPage label="经营与交付" content={{ domain: 'delivery' }} useDestination={useDestination}
    onDestinationConsumed={consumed} />)
  const frame = screen.getByTitle<HTMLIFrameElement>('经营与交付 · 运营监控仿真')
  if (!frame.contentWindow) throw new Error('内页未加载')
  const send = vi.spyOn(frame.contentWindow, 'postMessage')
  fireEvent.load(frame)
  expect(send).toHaveBeenCalledWith({ type: 'yuanshu-operations-page', target: 'risk' }, window.location.origin)
  expect(consumed).toHaveBeenCalledOnce()
})
