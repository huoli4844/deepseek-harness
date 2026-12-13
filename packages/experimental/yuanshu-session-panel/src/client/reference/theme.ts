/** 隔离面板主题桥接：只传递宿主已计算的外观值，不传递会话、凭据或业务数据。 */
const colors: Readonly<Record<string, string>> = {
  '--bg': '--dsw-alias-bg-primary', '--panel': '--dsw-alias-bg-layer-1', '--panel2': '--dsw-alias-bg-layer-2',
  '--line': '--dsw-alias-border-l3', '--line2': '--dsw-alias-border-l4',
  '--text': '--dsw-alias-label-primary', '--text2': '--dsw-alias-label-primary',
  '--muted': '--dsw-alias-label-secondary', '--faint': '--dsw-alias-label-tertiary',
  '--blue': '--dsw-alias-state-info-primary', '--violet': '--dsw-alias-state-business-primary',
  '--teal': '--dsw-alias-state-success-primary', '--green': '--dsw-alias-state-success-primary',
  '--amber': '--dsw-alias-state-warn-primary', '--red': '--dsw-alias-state-error-primary',
  '--blue-soft': '--dsw-alias-fill-selected', '--violet-soft': '--dsw-alias-fill-selected',
  '--teal-soft': '--dsw-alias-fill-selected', '--green-soft': '--dsw-alias-fill-selected',
  '--amber-soft': '--dsw-alias-fill-hover', '--red-soft': '--dsw-alias-fill-hover',
}

/** 解析颜色为浏览器计算值，避免 iframe 中引用父文档 CSS 变量失败。 */
export function panelTheme(element: HTMLElement): Readonly<Record<string, string>> {
  const probe = document.createElement('span')
  probe.style.display = 'none'
  element.append(probe)
  const result: Record<string, string> = {}
  for (const [name, token] of Object.entries(colors)) {
    probe.style.color = `var(${token})`
    result[name] = getComputedStyle(probe).color
  }
  const inherited = getComputedStyle(element)
  result['--sans'] = inherited.fontFamily
  result['--panel-font-size'] = inherited.fontSize
  result['--sh'] = 'none'
  result['--panel-radius'] = inherited.getPropertyValue('--dsw-radius-lg').trim() || '8px'
  result['--control-radius'] = inherited.getPropertyValue('--dsw-radius-md').trim() || '6px'
  probe.remove()
  return result
}

/** 发送一次外观快照，并在祖先主题或字体属性改变时更新；卸载释放所有监听。 */
export function observePanelTheme(frame: HTMLIFrameElement): () => void {
  const update = () => {
    frame.contentWindow?.postMessage({ type: 'yuanshu-panel-theme', values: panelTheme(frame) }, '*')
  }
  const observer = new MutationObserver(update)
  for (let node: HTMLElement | null = frame.parentElement; node; node = node.parentElement) {
    observer.observe(node, { attributes: true, attributeFilter: ['class', 'style', 'data-theme', 'data-ds-dark-theme'] })
  }
  frame.addEventListener('load', update)
  update()
  return () => { observer.disconnect(); frame.removeEventListener('load', update) }
}
