/** Web 控制台票据入口文案，不携带接口地址与内部诊断。 */
export const consoleSsoEn = {
  'consoleSso.opening': 'Opening YuanShu web platform…',
  'consoleSso.failed': 'Unable to open the web platform. Please try again later.',
  'consoleSso.loginRequired': 'Your sign-in has expired. Please sign in again.',
  'consoleSso.accountChanged': 'Your account or tenant changed. Click again to open the current tenant.',
  'consoleSso.close': 'OK',
} as const

/** 与英文逐项配对的中文文案。 */
export const consoleSsoZh: Record<keyof typeof consoleSsoEn, string> = {
  'consoleSso.opening': '正在打开元枢 Web 平台…',
  'consoleSso.failed': '无法打开元枢 Web 平台，请稍后重试。',
  'consoleSso.loginRequired': '登录状态已失效，请重新登录后重试。',
  'consoleSso.accountChanged': '账号或租户已切换，请重新点击以进入当前租户。',
  'consoleSso.close': '确定',
}
