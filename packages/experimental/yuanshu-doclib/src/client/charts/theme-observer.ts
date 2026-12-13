/** 图表主题监听：观察祖先主题属性及系统配色变化，合并到动画帧；不依赖 React 或图表引擎。 */
export function observeChartTheme(element: HTMLElement, update: () => void): () => void {
  let frame: number | undefined
  const schedule = () => {
    frame ??= requestAnimationFrame(() => { frame = undefined; update() })
  }
  const observer = new MutationObserver(schedule)
  for (let parent: HTMLElement | null = element; parent; parent = parent.parentElement) {
    observer.observe(parent, { attributes: true, attributeFilter: ['class', 'style', 'data-theme', 'data-color-scheme', 'data-ds-dark-theme'] })
  }
  const media = window.matchMedia('(prefers-color-scheme: dark)')
  media.addEventListener('change', schedule)
  return () => {
    observer.disconnect()
    media.removeEventListener('change', schedule)
    if (frame !== undefined) cancelAnimationFrame(frame)
  }
}
