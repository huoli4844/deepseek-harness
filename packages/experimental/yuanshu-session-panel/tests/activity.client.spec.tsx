// @vitest-environment jsdom
/** 验证模拟阶段、计时生命周期和隔离面板渲染，不调用业务接口。 */
import { runInNewContext } from 'node:vm'
import { act, cleanup, render } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { activityTiming, activityViewModel } from '../src/client/activity/viewmodel.ts'
import { useActivity } from '../src/client/activity/use-activity.ts'
import { loadEnterpriseGraph } from '../src/client/ontology/source.ts'
import { activityScript } from '../src/client/reference/activity.ts'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

it('演示阶段增加活动节点与智能体计数，最终展示 CASE-025 的复核路径', async () => {
  const graph = await loadEnterpriseGraph()
  const start = activityViewModel(0, true, graph)
  const end = activityViewModel(3, false, graph)
  expect(start.phase).toBe('running')
  expect(start.activeNodes?.size).toBeGreaterThan(0)
  expect(end.activeNodes?.size).toBeGreaterThan(start.activeNodes?.size ?? 0)
  expect(end.metrics).toEqual([`本体激活 ${end.activeNodes?.size} 个`, '智能体调用 5 个'])
  expect(end.path).toEqual(['CASE-025', 'HT-03 候选改派', '待生产与质量负责人复核'])
  expect(activityViewModel(0, true, undefined).metrics[0]).toBe('本体激活 — 个')
})

it('跟随会话运行、结束时停在当前阶段，下一轮重播', () => {
  vi.useFakeTimers()
  function Consumer({ running }: { readonly running: boolean }) {
    const activity = useActivity(running)
    return <p>{activity.phase} {activity.metrics[1]}</p>
  }
  const view = render(<Consumer running={false} />)
  expect(view.container.textContent).toContain('idle')
  view.rerender(<Consumer running />)
  expect(view.container.textContent).toContain('running 智能体调用 1 个')
  act(() => { vi.advanceTimersByTime(activityTiming.stepMs) })
  expect(view.container.textContent).toContain('running 智能体调用 3 个')
  view.rerender(<Consumer running={false} />)
  act(() => { vi.advanceTimersByTime(activityTiming.stepMs * 4) })
  expect(view.container.textContent).toContain('settled 智能体调用 3 个')
  view.rerender(<Consumer running />)
  expect(view.container.textContent).toContain('running 智能体调用 1 个')
})

it('隔离面板从等待状态更新为计数、流程标签和路径，并点亮旋转图', () => {
  const preview = document.implementation.createHTMLDocument()
  preview.body.innerHTML = '<div id="ontoCount"></div><div><div id="ontoHits"></div><div id="entList"></div><div id="pathList"></div></div>'
  const parent = {}
  const highlight = vi.fn()
  const events = new EventTarget()
  runInNewContext(activityScript, { document: preview, parent, window: events, NEB: { highlight } })
  const send = (index: number | undefined, source: object) => {
    const event = new Event('message')
    Object.assign(event, { source, data: { type: 'yuanshu-panel-activity', ...activityViewModel(index, true, undefined) } })
    events.dispatchEvent(event)
  }
  send(undefined, parent)
  expect(preview.body.textContent).toContain('等待检索')
  send(3, {})
  expect(preview.body.textContent).toContain('等待检索')
  send(3, parent)
  expect(preview.body.textContent).toContain('模拟演示中')
  expect(preview.body.textContent).toContain('智能体调用 5 个')
  expect(preview.body.textContent).toContain('S8 不合格')
  expect(preview.body.textContent).toContain('SOP · CASE-025 → HT-03 候选改派 → 待生产与质量负责人复核')
  expect(highlight).toHaveBeenLastCalledWith(['S5', 'C3', 'S8', 'C4'])
})
