/** 将主题颜色交给浏览器解析为图表可用的实际颜色；不把 light-dark/var 表达式直接交给 ECharts。 */
export function withChartColors<T>(element: HTMLElement, use: (read: (name: string, fallback?: string) => string) => T): T {
  const probe = document.createElement('span')
  probe.style.position = 'absolute'
  probe.style.visibility = 'hidden'
  probe.style.pointerEvents = 'none'
  probe.setAttribute('aria-hidden', 'true')
  element.append(probe)
  const canvas = document.createElement('canvas')
  canvas.width = 1; canvas.height = 1
  const context = canvas.getContext('2d', { willReadFrequently: true })
  const cache = new Map<string, string>()
  const read = (name: string, fallback = ''): string => {
    const stored = cache.get(name)
    if (stored !== undefined) return stored
    // 普通 color 属性按当前节点继承的 color-scheme 解析 light-dark 和间接变量。
    probe.style.color = `var(${name}, ${fallback || 'currentColor'})`
    const resolved = getComputedStyle(probe).color
    let color = resolved || fallback
    // 新版浏览器可能保留 oklch/color 表达式，像素转换统一到 ECharts 支持的 rgba。
    if (context && color) {
      context.clearRect(0, 0, 1, 1)
      context.fillStyle = color
      context.fillRect(0, 0, 1, 1)
      const pixel = context.getImageData(0, 0, 1, 1).data
      color = `rgba(${pixel[0]},${pixel[1]},${pixel[2]},${(pixel[3] ?? 255) / 255})`
    }
    cache.set(name, color)
    return color
  }
  try { return use(read) } finally { probe.remove() }
}
