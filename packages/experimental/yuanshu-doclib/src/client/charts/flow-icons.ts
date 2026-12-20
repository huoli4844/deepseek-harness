/** 业务流程卡片图标：按图标键生成线性 SVG 资源，由共享图表沿用主题色绘制。 */
const ICON_PATHS: Readonly<Record<string, string>> = {
  'file-add': '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M9 15h6"/><path d="M12 18v-6"/>',
  'file-text': '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/>',
  'file-input': '<path d="M4 22h14a2 2 0 0 0 2-2V7l-5-5H6a2 2 0 0 0-2 2v4"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M2 15h10"/><path d="m9 12 3 3-3 3"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
  'circle-check': '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>',
  database: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14a9 3 0 0 0 18 0V5"/><path d="M3 12a9 3 0 0 0 18 0"/>',
  list: '<path d="M8 6h13"/><path d="M8 12h13"/><path d="M8 18h13"/><path d="M3 6h.01"/><path d="M3 12h.01"/><path d="M3 18h.01"/>',
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  send: '<path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/>',
  files: '<path d="M20 7h-3a2 2 0 0 1-2-2V2"/><path d="M9 18a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h6l5 5v9a2 2 0 0 1-2 2Z"/><path d="M3 7v11a2 2 0 0 0 2 2h9"/>',
  workflow: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/><path d="M10 6h4a2 2 0 0 1 2 2v6"/>',
  'map-pin': '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
  check: '<path d="m5 12 5 5L20 7"/>',
  package: '<path d="m7.5 4.27 9 5.15"/><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
}

const ICON_ALIASES: Readonly<Record<string, string>> = {
  'file-copy': 'files', flowchart: 'workflow', warehouse: 'download', location: 'map-pin',
  'check-circle': 'circle-check', document: 'file-text', box: 'package',
}

function canonicalIcon(name: string | undefined): string {
  const key = name ?? ''
  const alias = ICON_ALIASES[key] ?? key
  return alias in ICON_PATHS ? alias : 'file-text'
}

/**
 * 返回节点图标在 24×24 视口中的 SVG 路径片段，供 SVG 渲染直接复用。
 * @param name - 图标键或别名。
 * @returns 仅包含路径与圆形的内部 SVG 标记。
 */
export function flowIconBody(name: string | undefined): string {
  return ICON_PATHS[canonicalIcon(name)] ?? ICON_PATHS['file-text'] ?? ''
}

/** 返回节点图标对应的富文本 token 名，不同图标使用独立背景图。 */
export function flowIconToken(name: string | undefined): string {
  return `icon_${canonicalIcon(name).replaceAll(/[^a-z0-9]/gu, '')}`
}

/** 生成带主题底色和主题线色的 SVG 图标 data URL。 */
export function flowIconImage(name: string | undefined, color: string, fill: string): string {
  const paths = ICON_PATHS[canonicalIcon(name)] ?? ICON_PATHS['file-text']
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="34" height="34" viewBox="0 0 34 34">'
    + `<rect width="34" height="34" rx="7" fill="${fill}"/>`
    + `<g transform="translate(7 7) scale(0.833333)" fill="none" stroke="${color}" stroke-width="2"`
    + ` stroke-linecap="round" stroke-linejoin="round">${paths}</g></svg>`
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

/** 构造 ECharts 富文本图标 token；每个图标独立背景图，尺寸按图表缩放比例计算。 */
export function flowIconRich(iconScale: number, color: string, fill: string): Record<string, object> {
  return Object.fromEntries(Object.keys(ICON_PATHS).map(key => [flowIconToken(key), {
    width: 34 * iconScale, height: 34 * iconScale, align: 'center', verticalAlign: 'middle',
    backgroundColor: { image: flowIconImage(key, color, fill) },
  }]))
}
