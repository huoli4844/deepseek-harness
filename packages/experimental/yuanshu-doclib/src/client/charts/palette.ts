/** 从主题状态色构造图表序列色，避开浅色主题接近黑色的通用品牌文字色。 */
export function chartPalette(read: (name: string) => string): string[] {
  const tokens = ['state-info-primary', 'state-success-primary', 'state-warn-primary',
    'state-error-primary', 'state-business-primary']
  return tokens.map(token => read(`--dsw-alias-${token}`).trim())
}
