/** 按登录租户挂载后台下发的插件包；本地 tenants 目录仅作为开发回退。 */
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import type { Context } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
import { getDshRuntimeVersion, resolveBundleDir } from '@deepseek-ai/dsh-app-boot'
import type {} from '@deepseek-ai/dsh-host-webserver'
import { loadYuanshuConfig, resolveYuanshuConfigAssetPath } from '@deepseek-ai/dsh-yuanshu-config'
import { registerTenantRuntime, type TenantPluginMeta } from './tenant-runtime.ts'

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
  const profile = ctx.get('profileContext')
  const homePath = ctx.get('dshHomePath')
  const pluginsDir = homePath === undefined ? '' : homePath('yuanshu-workbench', 'plugins')
  const runtimeModulesDir = profile === undefined ? undefined : resolve(dirname(profile.installAnchor), '..', '..')
  const specifierPackage = (specifier: string): string => specifier.startsWith('@')
    ? specifier.split('/').slice(0, 2).join('/')
    : specifier.split('/')[0] ?? specifier
  const pluginMeta = (_id: string, specifier: string): TenantPluginMeta | undefined => {
    if (profile === undefined) return undefined
    try {
      const packageDir = resolveBundleDir('dsh', specifierPackage(specifier), profile.installAnchor, profile.dir)
      const manifest: unknown = JSON.parse(readFileSync(join(packageDir, 'package.json'), 'utf8'))
      if (typeof manifest !== 'object' || manifest === null) return undefined
      const record = manifest as Record<string, unknown>
      return {
        version: typeof record.version === 'string' ? record.version : '',
        description: typeof record.description === 'string' ? record.description : '',
      }
    } catch (_unresolvedPackage) {
      // 运行环境缺少对应包清单时保留空版本与说明，已安装插件卡片仍可显示。
      return undefined
    }
  }
  ctx.inject(['webServer'], (scope) => {
    registerTenantRuntime(scope, {
      api,
      tenantsDir: dir,
      pluginsDir,
      builtinPackages: yuanshuConfig.presetPlugins.map(plugin => plugin.package),
      workbenchVersion: getDshRuntimeVersion(),
      ...(runtimeModulesDir === undefined ? {} : { runtimeModulesDir }),
      pluginMeta,
    })
    scope.logger.info('yuanshu: tenant runtime routes registered')
  })
}
