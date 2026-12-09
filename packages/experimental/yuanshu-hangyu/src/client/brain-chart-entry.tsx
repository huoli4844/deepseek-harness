/** 静态经营演示的图表适配入口；只将受控 ChartSpec 交给共享 ChartView，不实现业务图形或读取接口。 */
import { createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { ChartView } from '@deepseek-ai/dsh-yuanshu-workbench/src/client/charts/ChartView.tsx'
import { parseChartSpec } from '@deepseek-ai/dsh-yuanshu-workbench/src/client/charts/model.ts'

const roots = new Map<Element, Root>()

/** 浮动工作卡的位置投影为受控节点坐标，让拖动后的连线端点继续跟随卡片。 */
function agentLayout(spec: ReturnType<typeof parseChartSpec>, element: HTMLElement): ReturnType<typeof parseChartSpec> {
  if (spec.kind !== 'agent-network') return spec
  const panel = element.closest('[data-brain-panel]')
  const box = element.getBoundingClientRect()
  if (box.width <= 44 || box.height <= 72 || !panel) return spec
  const cards = [...panel.querySelectorAll<HTMLElement>('[data-ad-node]')]
  const positioned = spec.nodes.map((node) => {
    const card = cards.find(card => card.dataset.adNode === node.key)
    if (!card) return node
    const rect = card.getBoundingClientRect()
    const x = rect.left + rect.width / 2 < box.left + box.width / 2 ? rect.right + 7 : rect.left - 7
    const y = rect.top + rect.height / 2
    return { ...node, x: Math.max(0, Math.min(100, (x - box.left - 22) / (box.width - 44) * 100)),
      y: Math.max(0, Math.min(100, (box.bottom - 42 - y) / (box.height - 72) * 100)) }
  })
  const radius = Math.min(box.width * 0.205, box.height * 0.28) + 7
  return { ...spec, nodes: positioned.map((node) => {
    if (!node.key.startsWith('port-')) return node
    const target = positioned.find(candidate => candidate.key === node.key.slice(5))
    if (!target) return node
    const dx = (target.x - 50) / 100 * (box.width - 44), dy = (target.y - 50) / 100 * (box.height - 72)
    const distance = Math.max(1, Math.hypot(dx, dy))
    return { ...node, x: 50 + dx / distance * radius / (box.width - 44) * 100,
      y: 50 + dy / distance * radius / (box.height - 72) * 100 }
  }) }
}

/** 卸载旧范围图表，释放尺寸观察器与 ECharts 实例。 */
function release(): void {
  for (const root of roots.values()) root.unmount()
  roots.clear()
}

/** 经营视角可见后挂载图表，图表点击只切换当前工厂范围。 */
function mount(): void {
  for (const [element, root] of roots) {
    if (!element.isConnected) { root.unmount(); roots.delete(element) }
  }
  const panel = document.querySelector('[data-brain-panel].is-active')
  if (!panel) return
  for (const element of panel.querySelectorAll<HTMLElement>(
    '[data-executive-chart], [data-factory-chart], [data-equipment-chart], [data-agent-chart], [data-agent-wave], [data-preview-chart], [data-analysis-chart], [data-neural-chart], [data-neural-metric]')) {
    if (roots.has(element)) continue
    if (!element.clientWidth || !element.clientHeight) continue
    try {
      const spec = agentLayout(parseChartSpec(JSON.parse(element.dataset.chartSpec ?? 'null')), element)
      const root = createRoot(element)
      roots.set(element, root)
      const selectable = element.dataset.executiveChart === 'contribution'
        || element.dataset.executiveChart === 'cost' && panel.getAttribute('data-executive-scope') === 'all'
      const scheduling = element.dataset.factoryChart === 'schedule'
      const equipment = element.dataset.equipmentChart === 'schedule'
      const agents = element.hasAttribute('data-agent-chart')
      const neural = element.hasAttribute('data-neural-chart')
      root.render(createElement(ChartView, { spec, ...(selectable || scheduling || equipment || agents || neural ? {
        onDataClick: (index: number) => { window.dispatchEvent(new CustomEvent(neural ? 'hangyu-neural-select' : agents ? 'hangyu-agent-chart-select'
          : equipment ? 'hangyu-equipment-chart-select'
            : scheduling ? 'hangyu-factory-chart-select' : 'hangyu-executive-chart-select', { detail: { index } })) },
      } : {}) }))
    } catch {
      element.textContent = '经营图表暂不可用，请重新打开此场景。'
    }
  }
}

window.addEventListener('hangyu-executive-before-render', release)
window.addEventListener('hangyu-executive-render', mount)
window.addEventListener('hangyu-factory-before-render', release)
window.addEventListener('hangyu-factory-render', mount)
window.addEventListener('hangyu-equipment-before-render', release)
window.addEventListener('hangyu-equipment-render', mount)
window.addEventListener('hangyu-agents-before-render', release)
window.addEventListener('hangyu-agents-render', mount)
window.addEventListener('hangyu-preview-render', mount)
window.addEventListener('hangyu-analysis-render', mount)
window.addEventListener('hangyu-neural-render', mount)
window.addEventListener('hangyu-agents-update', (event) => {
  if (!(event instanceof CustomEvent)) return
  const detail: unknown = event.detail
  if (!detail || typeof detail !== 'object' || !('graph' in detail)) return
  const element = document.querySelector<HTMLElement>('[data-brain-panel="agents"] [data-agent-chart]')
  if (!element) return
  const spec = agentLayout(parseChartSpec(detail.graph), element)
  element.dataset.chartSpec = JSON.stringify(spec)
  element.firstElementChild?.dispatchEvent(new CustomEvent('chart-network-update', { detail: spec }))
})
window.addEventListener('hangyu-agents-wave', (event) => {
  if (!(event instanceof CustomEvent)) return
  const spec = parseChartSpec(event.detail)
  if (spec.kind !== 'waveform') return
  const element = document.querySelector<HTMLElement>('[data-agent-wave]')
  if (!element) return
  element.dataset.chartSpec = JSON.stringify(spec)
  element.firstElementChild?.dispatchEvent(new CustomEvent('chart-waveform-update', { detail: spec }))
})
window.addEventListener('hangyu-operating-navigate', mount)
window.addEventListener('pagehide', release)
mount()
