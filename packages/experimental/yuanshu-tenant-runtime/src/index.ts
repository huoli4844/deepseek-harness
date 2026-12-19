/** 按登录租户挂载 tenants/<租户标识>/ 下的插件目录；基础插件不在此处加载。 */
import type { Context } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
import type {} from '@deepseek-ai/dsh-host-webserver'
import { loadYuanshuConfig, resolveYuanshuConfigAssetPath } from '@deepseek-ai/dsh-yuanshu-config'
import { registerTenantRuntime } from './tenant-runtime.ts'

/** Stable plugin name shown by the Loader. */
export const name = 'yuanshu-tenant-runtime'

/** 租户运行时配置。 */
export interface Config {
  /** 元枢业务 API 前缀覆盖；未填写时读取 config/yuanshu.json。 */
  api?: string
  /** 存放各租户目录的根目录覆盖；未填写时读取 config/yuanshu.json。 */
  dir?: string
}

/** 校验与默认值。 */
export const Config: z<Config> = z.object({
  api: z.string(),
  dir: z.string(),
})

/**
 * 注册租户运行时插件。
 * @param ctx - 宿主插件上下文。
 * @param config - 元枢 API 地址与租户目录。
 */
export function apply(ctx: Context, config: Config): void {
  const yuanshuConfig = loadYuanshuConfig()
  const api = (config.api ?? yuanshuConfig.endpoints.tenantApi).replace(/\/+$/u, '')
  const configuredDir = (config.dir ?? yuanshuConfig.runtime.tenantsDir).trim()
  const dir = configuredDir === '' ? '' : resolveYuanshuConfigAssetPath(configuredDir)
  if (dir === '') {
    ctx.logger.info('yuanshu: tenant runtime disabled; set runtime.tenantsDir in config/yuanshu.json to mount tenant plugins')
    return
  }
  ctx.inject(['webServer'], (scope) => {
    registerTenantRuntime(scope, { api, tenantsDir: dir })
    scope.logger.info('yuanshu: tenant runtime routes registered')
  })
}
