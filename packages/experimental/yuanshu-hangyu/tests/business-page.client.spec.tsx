// @vitest-environment jsdom
/** 验证侧栏入口直接装载对应原页，不依赖制造概览服务。 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
vi.mock('@deepseek-ai/dsh-yuanshu-platform-core/client', async () => ({
  ...(await import('../../yuanshu-platform-core/src/client/shared/locale-context.tsx')),
}))
import { BusinessPage } from '../src/client/BusinessPage.tsx'
import { TestLocaleScope } from './locale-scope.tsx'

afterEach(cleanup)

it('业务入口更新时只更新当前面板自己的文档', () => {
  const view = render(<TestLocaleScope><BusinessPage key="quality" label="质量" content={{ domain: 'quality' }} /></TestLocaleScope>)
  view.rerender(<TestLocaleScope><BusinessPage key="energy" label="能源" content={{ domain: 'energy' }} /></TestLocaleScope>)
  const frame = screen.getByTitle('能源 · 运营监控仿真')
  expect(frame.getAttribute('src')).toBe('/yuanshu-hangyu/brain/index.html?business=energy&lang=zh')
  expect(view.container.querySelectorAll('iframe')).toHaveLength(1)
  view.unmount()
  expect(frame.isConnected).toBe(false)
})

it('两个业务入口各自持有独立监控文档', () => {
  render(<TestLocaleScope><><BusinessPage label="质量与返修" content={{ domain: 'quality' }} /><BusinessPage label="能源管理" content={{ domain: 'energy' }} /></></TestLocaleScope>)
  const frames = screen.getAllByTitle(/运营监控仿真/u)
  expect(frames).toHaveLength(2)
  expect(frames[0]).not.toBe(frames[1])
  expect(frames.map(frame => frame.getAttribute('src'))).toEqual([
    '/yuanshu-hangyu/brain/index.html?business=quality&lang=zh',
    '/yuanshu-hangyu/brain/index.html?business=energy&lang=zh',
  ])
})

it.each(['delivery', 'capacity', 'quality', 'equipment', 'energy'] as const)('%s 首屏加载对应监控分页', (domain) => {
  render(<TestLocaleScope><BusinessPage label="航宇业务" content={{ domain }} /></TestLocaleScope>)
  const frame = screen.getByTitle('航宇业务 · 运营监控仿真')
  expect(frame.getAttribute('src')).toBe(`/yuanshu-hangyu/brain/index.html?business=${domain}&lang=zh`)
  expect(frame.getAttribute('sandbox')).toBe('allow-scripts allow-same-origin')
  expect(screen.queryByRole('button')).toBeNull()
})

it('英文语言下业务页标题与 iframe 语言参数同步切换', () => {
  render(<TestLocaleScope active="en"><BusinessPage label="Delivery" content={{ domain: 'delivery' }} /></TestLocaleScope>)
  const frame = screen.getByTitle('Delivery · Operations simulation')
  expect(frame.getAttribute('src')).toBe('/yuanshu-hangyu/brain/index.html?business=delivery&lang=en')
})

it('经营与交付加载完成后接收运行面板的目标定位并清除待办目标', () => {
  const consumed = vi.fn()
  const useDestination = <Selected,>(select: (value: string | undefined) => Selected): Selected => select('risk:1')
  render(<TestLocaleScope><BusinessPage label="经营与交付" content={{ domain: 'delivery' }} useDestination={useDestination}
    onDestinationConsumed={consumed} /></TestLocaleScope>)
  const frame = screen.getByTitle<HTMLIFrameElement>('经营与交付 · 运营监控仿真')
  if (!frame.contentWindow) throw new Error('内页未加载')
  const send = vi.spyOn(frame.contentWindow, 'postMessage')
  fireEvent.load(frame)
  expect(send).toHaveBeenCalledWith({ type: 'yuanshu-operations-page', target: 'risk' }, window.location.origin)
  expect(consumed).toHaveBeenCalledOnce()
})
