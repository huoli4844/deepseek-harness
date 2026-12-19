/** 元枢预制插件更新插件：定时检查固定配置中的插件来源并更新可覆盖的预制插件。 */
import type { Context } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
import { loadYuanshuConfig } from '@deepseek-ai/dsh-yuanshu-config'
import type {} from '@deepseek-ai/dsh-plugin-manager'
import type {} from '@deepseek-ai/dsh-plugin-market'
import { YuanshuPluginUpdater } from './updater.ts'

export type {
  YuanshuPluginAppliedUpdate,
  YuanshuPluginAvailableUpdate,
  YuanshuPluginManager,
  YuanshuPluginMarket,
  YuanshuPluginUpdaterLogger,
  YuanshuPluginUpdaterState,
  YuanshuPluginUpdateFailure,
} from './updater.ts'
export { findPresetUpdate, YuanshuPluginUpdater } from './updater.ts'

declare module '@deepseek-ai/cordis' {
  interface Context {
    /** 元枢预制插件更新服务。 */
    yuanshuPluginUpdater: YuanshuPluginUpdater
  }
}

/** Stable plugin name shown by the Loader. */
export const name = 'yuanshu-plugin-updater'

/** 预制插件更新插件依赖的宿主服务。 */
export const inject = ['pluginManager']

/** 插件不接收额外配置；更新策略统一读取 config/yuanshu.json。 */
export interface Config {}

/** 空配置结构。 */
export const Config: z<Config> = z.object({})

/**
 * 注册预制插件更新服务和定时检查。
 * @param ctx - 宿主插件上下文。
 * @param _config - 未使用的插件配置。
 */
export function apply(ctx: Context, _config: Config = {}): void {
  const config = loadYuanshuConfig()
  const updater = new YuanshuPluginUpdater(
    config,
    ctx.pluginManager,
    () => ctx.get('pluginMarket'),
    {
      info: (message) => { ctx.logger.info(message) },
      warn: (message) => { ctx.logger.warn(message) },
    },
  )
  ctx.provide('yuanshuPluginUpdater', updater)
  let disposed = false
  ctx.effect(() => () => { disposed = true }, 'yuanshu plugin updater lifecycle')
  if (config.pluginUpdates.mode !== 'manual') {
    ctx.effect(() => {
      const timer = setInterval(() => {
        void updater.check().catch((error: unknown) => {
          ctx.logger.warn(`yuanshu plugin updater: ${error instanceof Error ? error.message : String(error)}`)
        })
      }, updater.intervalMs)
      timer.unref()
      return () => { clearInterval(timer) }
    }, 'yuanshu plugin updater timer')
    queueMicrotask(() => {
      if (disposed) return
      void updater.check().catch((error: unknown) => {
        ctx.logger.warn(`yuanshu plugin updater: ${error instanceof Error ? error.message : String(error)}`)
      })
    })
  }
}
