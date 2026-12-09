// @vitest-environment jsdom
/** 多节点详情验收；只检查布局和图表事件，不连接后台。 */
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { expect, it } from 'vitest'

it('打开多个详情后保留各自位置和连线，关闭时释放节点', async () => {
  document.body.innerHTML = '<section id="space"><div id="chart"></div><aside data-nn-node-peek hidden></aside></section>'
  const root = document.querySelector<HTMLElement>('#space')!
  const chart = document.querySelector<HTMLElement>('#chart')!
  Object.defineProperty(root, 'clientWidth', { value: 1280 })
  Object.defineProperty(root, 'clientHeight', { value: 720 })
  window.eval(await readFile(resolve('packages/experimental/yuanshu-hangyu/demo/brain/brain-neural-details.js'), 'utf8'))
  window.eval("window.detailTest = HangyuNeuralDetails.mount(document.querySelector('#space'), document.querySelector('#chart'), id => '<h3>' + id + '</h3>')")
  const pins: unknown[] = []
  chart.addEventListener('chart-neural-pin', (event) => { if (event instanceof CustomEvent) pins.push(event.detail) })
  try {
    window.eval("detailTest.open('dispatch', { x: 600, y: 260 }); detailTest.open('process', { x: 700, y: 350 })")
    expect(root.querySelectorAll('.nn-pinned-detail')).toHaveLength(2)
    expect(root.querySelectorAll('.nn-detail-links path')).toHaveLength(2)
    const first = root.querySelector<HTMLElement>('[data-nn-detail-key="dispatch"]')!
    const position = first.style.cssText
    chart.dispatchEvent(new CustomEvent('chart-neural-geometry', { detail: { points: [
      { key: 'dispatch', x: 610, y: 280 }, { key: 'process', x: 710, y: 370 },
    ] } }))
    expect(first.style.cssText).toBe(position)
    expect(root.querySelector('.nn-detail-links path')?.getAttribute('d')).toContain('M 610 280')
    window.eval("detailTest.open('dispatch', { x: 610, y: 280 })")
    expect(root.querySelectorAll('.nn-pinned-detail')).toHaveLength(2)
    first.querySelector<HTMLButtonElement>('button')!.click()
    expect(root.querySelectorAll('.nn-pinned-detail')).toHaveLength(1)
    expect(pins).toContainEqual({ key: 'dispatch', pinned: false })
  } finally { window.eval('detailTest.dispose(); delete window.detailTest'); document.body.innerHTML = '' }
})
