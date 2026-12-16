/** 业务流程图谱导出：将 SVG 与其主题变量固化为 PNG 并触发下载；不修改页面状态。 */
import { FLOW_MAP_STYLES } from './flow-map-styles.ts'

function resolveStyles(container: HTMLElement): string {
  const computed = getComputedStyle(container)
  return FLOW_MAP_STYLES.replace(/var\((--[a-z0-9-]+)\)/gu, (match: string, token: string) => {
    const value = computed.getPropertyValue(token).trim()
    return value === '' ? match : value
  })
}

/**
 * 把图谱 SVG 连同已解析的主题颜色导出为 PNG。
 * @param svg - 当前渲染的 SVG 节点。
 * @param container - 用于读取主题变量的图谱容器。
 * @param title - 导出文件名。
 * @param width - 逻辑画布宽度。
 * @param height - 逻辑画布高度。
 */
export function exportFlowMapImage(
  svg: SVGSVGElement, container: HTMLElement, title: string, width: number, height: number,
): void {
  const clone = svg.cloneNode(true) as SVGSVGElement
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
  clone.setAttribute('width', String(width))
  clone.setAttribute('height', String(height))
  const style = clone.querySelector('style')
  if (style !== null) style.textContent = resolveStyles(container)
  const source = new XMLSerializer().serializeToString(clone)
  const url = URL.createObjectURL(new Blob([source], { type: 'image/svg+xml;charset=utf-8' }))
  const computed = getComputedStyle(container)
  const background = computed.getPropertyValue('--dsw-alias-bg-primary').trim()
  const image = new Image()
  image.onload = () => {
    const canvas = document.createElement('canvas')
    canvas.width = width * 2
    canvas.height = height * 2
    const context = canvas.getContext('2d')
    if (context !== null) {
      context.scale(2, 2)
      if (background !== '') {
        context.fillStyle = background
        context.fillRect(0, 0, width, height)
      }
      context.drawImage(image, 0, 0, width, height)
      const link = document.createElement('a')
      link.download = `${title.replaceAll(/[\\/:*?"<>|]/gu, '_')}.png`
      link.href = canvas.toDataURL('image/png')
      link.click()
    }
    URL.revokeObjectURL(url)
  }
  image.onerror = () => { URL.revokeObjectURL(url) }
  image.src = url
}
