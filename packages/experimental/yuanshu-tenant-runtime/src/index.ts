/** 按登录租户挂载 tenants/<租户标识>/ 下的插件目录；基础插件不在此处加载。 */
import type { Context } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
import type {} from '@deepseek-ai/dsh-host-webserver'
import { registerTenantRuntime } from './tenant-runtime.ts'

/** Stable plugin name shown by the Loader. */
export const name = 'yuanshu-tenant-runtime'

/** 租户运行时配置。 */
export interface Config {
  /** 元枢业务 API 前缀，用于校验员工与租户归属。 */
  api: string
  /** 存放各租户目录的根目录；留空时不挂载任何租户插件。 */
  dir: string
}

/** 校验与默认值。 */
export const Config: z<Config> = z.object({
  api: z.string().required(),
  dir: z.string().default(''),
})

/**
 * 注册租户运行时插件。
 * @param ctx - 宿主插件上下文。
 * @param config - 元枢 API 地址与租户目录。
 */
export function apply(ctx: Context, config: Config): void {
  const dir = config.dir.trim()
  if (dir === '') {
    ctx.logger.info('yuanshu: tenant runtime disabled; set YUANSHU_TENANTS_DIR to mount tenant plugins')
    return
  }
  ctx.inject(['webServer'], (scope) => {
    registerTenantRuntime(scope, { api: config.api, tenantsDir: dir })
    scope.logger.info('yuanshu: tenant runtime routes registered')
  })
}
