/** 独立问题反馈宿主；注册授权代理，不依赖元枢工作台插件。 */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-host-webserver'
import z from '@deepseek-ai/schemastery'
import { loadYuanshuConfig } from '@deepseek-ai/dsh-yuanshu-config'
import { registerFeedbackRoutes } from './feedback/routes.ts'

/** 独立插件名称。 */
export const name = 'yuanshu-feedback'
/** 反馈后台配置，不接收浏览器提供的服务地址。 */
export interface Config {
  /** 反馈后台的基础地址覆盖；未填写时读取 config/yuanshu.json。 */
  readonly apiUrl?: string
}
/** 默认使用 config/yuanshu.json 中的统一配置。 */
export const Config: z<Config> = z.object({ apiUrl: z.string() })
/** 等待 Harness 同源服务就绪。 */
export const inject = ['webServer']
/** 插件卸载时释放提交与上传路由。 */
export function apply(ctx: Context, config: Config): void {
  const apiUrl = config.apiUrl ?? loadYuanshuConfig().endpoints.feedbackApi
  registerFeedbackRoutes(ctx, apiUrl.replace(/\/+$/u, ''))
}
