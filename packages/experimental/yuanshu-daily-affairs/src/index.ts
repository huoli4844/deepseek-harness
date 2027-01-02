/** 日常事务宿主入口：注册生效公告只读代理，其余数据复用元枢工作台既有授权代理。 */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-host-webserver'
import z from '@deepseek-ai/schemastery'
import { loadYuanshuConfig } from '@deepseek-ai/dsh-yuanshu-config'
import { registerNoticeRoutes } from './notices/routes.ts'

/** 插件名称。 */
export const name = 'yuanshu-daily-affairs'

/** 公告代理的后台地址配置。 */
export interface Config {
  /** 元枢后台基础地址覆盖；未填写时读取 config/yuanshu.json。 */
  readonly apiUrl?: string
}

/** 默认使用 config/yuanshu.json 中的统一配置。 */
export const Config: z<Config> = z.object({ apiUrl: z.string() })

/** 等待 Harness 同源服务就绪。 */
export const inject = ['webServer']

/**
 * 注册日常事务宿主路由。
 * @param ctx - 宿主上下文。
 * @param config - 插件配置，可覆盖后台地址。
 */
export function apply(ctx: Context, config: Config): void {
  const api = (config.apiUrl ?? loadYuanshuConfig().endpoints.platformApi).replace(/\/+$/u, '')
  registerNoticeRoutes(ctx, api)
}
