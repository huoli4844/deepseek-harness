/** 元枢桌面发行配置：统一默认业务包和登录入口策略，不依赖 Electron 或网络服务。 */

/** 安装版必带并默认启用的元枢业务包。 */
export const YUANSHU_DESKTOP_BUNDLES = [
  '@deepseek-ai/dsh-yuanshu-doclib',
  '@deepseek-ai/dsh-yuanshu-hangyu',
  '@deepseek-ai/dsh-yuanshu-work-records',
  '@deepseek-ai/dsh-yuanshu-engineering-calendar',
  '@deepseek-ai/dsh-yuanshu-procurement-center',
  '@deepseek-ai/dsh-yuanshu-project-management',
  '@deepseek-ai/dsh-yuanshu-material-center',
  '@deepseek-ai/dsh-yuanshu-quality-center',
  '@deepseek-ai/dsh-yuanshu-finance-center',
  '@deepseek-ai/dsh-yuanshu-human-center',
  '@deepseek-ai/dsh-yuanshu-my-tasks',
  '@deepseek-ai/dsh-yuanshu-hangyu-tasks',
  '@deepseek-ai/dsh-yuanshu-feedback',
  '@deepseek-ai/dsh-yuanshu-ai-assistant',
  '@deepseek-ai/dsh-yuanshu-session-panel',
  '@deepseek-ai/dsh-yuanshu-avatar-voice',
  '@deepseek-ai/dsh-yuanshu-avatar-proactive',
  '@deepseek-ai/dsh-yuanshu-avatar-3d',
  '@deepseek-ai/dsh-yuanshu-platform-core',
  '@deepseek-ai/dsh-yuanshu-skills',
] as const

/** 安装版默认使用元枢登录；显式环境开关仅用于开发和旧入口回归诊断。 */
export function usesYuanshuDesktopLogin(packaged: boolean, environment: NodeJS.ProcessEnv): boolean {
  const override = environment.DSH_DESKTOP_WEB_LOGIN
  return override === undefined ? packaged : override !== '0'
}
