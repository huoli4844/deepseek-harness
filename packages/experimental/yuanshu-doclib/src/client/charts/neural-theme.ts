/** 神经网络渲染主题：优先读取系统设计令牌，独立原型回退到航宇令牌，并派生标签与画布用色。 */
import { withChartColors } from './theme-colors.ts'

/** 神经网络一次绘制使用的主题颜色；全部由当前元素的实际 CSS 颜色解析得到。 */
export interface NeuralTheme {
  readonly dark: boolean
  readonly surface: string
  readonly ink: string
  readonly muted: string
  readonly border: string
  readonly font: string
  readonly colors: readonly string[]
  readonly labelBg: string
  readonly packetBg: string
  readonly labelBorder: string
}

/** 把 rgba/rgb 颜色转为指定透明度，保持色相不变；无法解析时原样返回。 */
export function withAlpha(color: string, alpha: number): string {
  const match = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/u.exec(color)
  if (!match) return color
  return `rgba(${match[1] ?? '0'}, ${match[2] ?? '0'}, ${match[3] ?? '0'}, ${alpha})`
}

function luminance(color: string): number {
  const match = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/u.exec(color)
  if (!match) return 1
  return (Number(match[1]) * 0.299 + Number(match[2]) * 0.587 + Number(match[3]) * 0.114) / 255
}

/** 读取当前元素继承的宿主主题；浅色主题采用系统表面色标签，深色主题保留暗底样式。 */
export function readNeuralTheme(element: HTMLElement): NeuralTheme {
  const font = getComputedStyle(element).fontFamily.trim() || '"PingFang SC", sans-serif'
  return withChartColors(element, (read) => {
    const token = (alias: string, hangyu: string, fallback: string) =>
      read(`--dsw-alias-${alias}`, read(`--dsw-hangyu-${hangyu}`, fallback))
    const surface = token('bg-primary', 'surface', '#ffffff')
    const ink = token('label-primary', 'text', '#0f1115')
    const muted = token('label-secondary', 'muted', '#61666b')
    const border = token('border-l4', 'line', '#00000029')
    const dark = luminance(surface) < 0.5
    const colors = [
      token('state-info-primary', 'cyan', '#3b82f6'),
      token('state-business-primary', 'blue', '#4176e6'),
      token('state-warn-primary', 'amber', '#f59e0b'),
      token('state-success-primary', 'green', '#22c55e'),
      token('state-business-primary', 'violet', '#4176e6'),
      token('state-error-primary', 'red', '#ec1313'),
      token('state-business-primary', 'pink', '#4176e6'),
    ]
    return {
      dark, surface, ink, muted, border, font, colors,
      labelBg: dark ? withAlpha(surface, 0.82) : withAlpha(surface, 0.94),
      packetBg: dark ? withAlpha(surface, 0.92) : withAlpha(surface, 0.97),
      labelBorder: dark ? withAlpha(ink, 0.16) : border,
    }
  })
}
