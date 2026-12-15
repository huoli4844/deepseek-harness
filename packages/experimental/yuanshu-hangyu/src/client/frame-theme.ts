/** 同源监控页主题桥接：只同步外观，不传递凭据、业务数据或修改页面布局。 */
const tokens: Readonly<Record<string, string>> = {
  bg: '--dsw-alias-bg-base', surface: '--dsw-alias-bg-layer-1', raised: '--dsw-alias-fill-hover',
  text: '--dsw-alias-label-primary', muted: '--dsw-alias-label-secondary', dim: '--dsw-alias-label-tertiary',
  line: '--dsw-alias-border-l2', selected: '--dsw-alias-fill-selected',
  blue: '--dsw-alias-state-info-primary', green: '--dsw-alias-state-success-primary',
  amber: '--dsw-alias-state-warn-primary', red: '--dsw-alias-state-error-primary',
  violet: '--dsw-alias-state-business-primary',
}

/** 将宿主已解析的颜色与字体送入同源 iframe，并在主题切换和重载时同步。 */
export function observeFrameTheme(frame: HTMLIFrameElement): () => void {
  const update = () => {
    const target = frame.contentDocument?.documentElement
    if (!target || !frame.isConnected) return
    const probe = document.createElement('span')
    probe.hidden = true
    frame.parentElement?.append(probe)
    for (const [name, token] of Object.entries(tokens)) {
      probe.style.color = `var(${token})`
      target.style.setProperty(`--host-${name}`, getComputedStyle(probe).color)
    }
    const style = getComputedStyle(frame)
    target.style.setProperty('--host-font', style.fontFamily)
    target.style.setProperty('--host-font-size', style.fontSize || '13px')
    target.style.setProperty('--host-radius', style.getPropertyValue('--dsw-radius-lg').trim() || '8px')
    target.style.setProperty('--host-control-radius', style.getPropertyValue('--dsw-radius-md').trim() || '6px')
    const dark = document.body.hasAttribute('data-ds-dark-theme')
    target.dataset.harnessTheme = dark ? 'dark' : 'light'
    target.style.colorScheme = dark ? 'dark' : 'light'
    probe.remove()
  }
  const observer = new MutationObserver(update)
  for (let node = frame.parentElement; node; node = node.parentElement) {
    observer.observe(node, { attributes: true, attributeFilter: ['class', 'style', 'data-theme', 'data-ds-dark-theme'] })
  }
  frame.addEventListener('load', update)
  update()
  return () => { observer.disconnect(); frame.removeEventListener('load', update) }
}
