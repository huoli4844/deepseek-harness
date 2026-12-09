/** 将演示页本地资源嵌入 HTML，避免隔离 iframe 的子资源加载差异；不访问业务接口。 */

/** 成本页按原始引用顺序加载的本地资源。 */
export const COST_ASSETS = [
  'hifi.css', 'cost.css', 'hifi.js', 'cost-engine.js', 'qa-engine.js', 'cost-app.js', 'live-data.js',
] as const

/** 制造流程页按原始引用顺序加载的本地资源。 */
export const MANUFACTURING_ASSETS = ['hifi.css', 'hifi.js', 'app.js', 'live-data.js', 'scenario-data.js',
  'scenario-early.js', 'scenario-late.js', 'order-detail.js', 'order-list.js', 'equipment-detail.js'] as const

/** 用同包资源替换相对引用；缺少资源时直接报错，避免返回半成品。 */
function inlineAssets<Name extends string>(html: string, names: readonly Name[], assets: Readonly<Partial<Record<Name, string>>>): string {
  let result = html
  for (const name of names) {
    const content = assets[name]
    if (content === undefined) throw new Error(`航宇演示资源缺失：${name}`)
    const link = `<link rel="stylesheet" href="${name}">`
    const script = `<script src="${name}"></script>`
    const marker = name.endsWith('.css') ? link : script
    if (!result.includes(marker)) throw new Error(`航宇演示引用缺失：${name}`)
    if (name.endsWith('.css')) {
      result = result.replace(marker, () => `<style>\n${content}\n</style>`)
    } else {
      result = result.replace(marker, () => `<script>\n${content}\n</script>`)
    }
  }
  return result
}

/** 将成本页的样式和脚本嵌入页面。 */
export function inlineCostAssets(html: string, assets: Readonly<Partial<Record<(typeof COST_ASSETS)[number], string>>>): string {
  return inlineAssets(html, COST_ASSETS, assets)
}

/** 将制造流程页的样式和脚本嵌入页面。 */
export function inlineManufacturingAssets(
  html: string,
  assets: Readonly<Partial<Record<(typeof MANUFACTURING_ASSETS)[number], string>>>,
): string {
  return inlineAssets(html, MANUFACTURING_ASSETS, assets)
}
