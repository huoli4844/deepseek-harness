// @vitest-environment jsdom
/** 验证隔离面板的固定入口与来源校验。 */
import { runInNewContext } from 'node:vm'
import { expect, it, vi } from 'vitest'
import { observePanelNavigation, panelNavigationScript } from '../src/client/reference/navigation.ts'

it('当前面板可以打开图谱和两个业务页面，拒绝其他来源并在卸载时释放', () => {
  const frame = document.createElement('iframe')
  document.body.append(frame)
  const received: unknown[] = []
  const navigate = (event: Event) => {
    if (event instanceof CustomEvent) {
      const detail: unknown = event.detail
      received.push(detail)
    }
  }
  const open = vi.fn()
  window.addEventListener('yuanshu-operations-navigate', navigate)
  const release = observePanelNavigation(frame, open)
  const send = (target: string, source = frame.contentWindow) => {
    window.dispatchEvent(new MessageEvent('message', { source, data: { type: 'yuanshu-panel-navigate', target } }))
  }
  try {
    send('ontology', window)
    send('analysis')
    send('https://example.com')
    expect(open).not.toHaveBeenCalled()
    expect(received).toEqual([])
    send('ontology')
    expect(open).toHaveBeenCalledTimes(1)
    for (const target of ['overview', 'risk']) send(target)
    expect(received).toEqual(['overview', 'risk'])
  } finally {
    release()
    window.removeEventListener('yuanshu-operations-navigate', navigate)
  }
  send('ontology')
  frame.remove()
  expect(open).toHaveBeenCalledTimes(1)
})

it('实时本体标题、旋转画布与流程数量均可点击或按键打开，拖动后不会误开', () => {
  const page = document.implementation.createHTMLDocument()
  page.body.innerHTML = '<div class="block"><span class="bh">实时本体</span><canvas id="onto3d"></canvas>'
    + '<span id="ontoFlowCount">16 流程</span><span id="ontoFlowLeg">根过程 → 16 流程</span></div>'
  const parent = { postMessage: vi.fn() }
  const wasDragged = vi.fn(() => false)
  runInNewContext(panelNavigationScript, { document: page, parent, NEB: { wasDragged } })
  const canvas = page.querySelector('canvas')
  const header = page.querySelector('.bh')
  const flowCount = page.querySelector('#ontoFlowCount')
  const flowLeg = page.querySelector('#ontoFlowLeg')
  header?.dispatchEvent(new MouseEvent('click'))
  canvas?.dispatchEvent(new MouseEvent('click', { detail: 1 }))
  header?.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }))
  canvas?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))
  flowCount?.dispatchEvent(new MouseEvent('click'))
  flowLeg?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))
  expect(parent.postMessage).toHaveBeenCalledTimes(6)
  expect(parent.postMessage).toHaveBeenLastCalledWith({ type: 'yuanshu-panel-navigate', target: 'ontology' }, '*')
  wasDragged.mockReturnValue(true)
  canvas?.dispatchEvent(new MouseEvent('click', { detail: 1 }))
  expect(parent.postMessage).toHaveBeenCalledTimes(6)
})
