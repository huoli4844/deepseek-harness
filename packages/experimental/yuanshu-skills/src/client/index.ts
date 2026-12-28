/** 元枢市场客户端入口：注册主面板与左侧栏图标。 */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import type {} from '@deepseek-ai/dsh-client-ui-layout/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type {} from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from '@deepseek-ai/dsh-client-ui-sidebar/client'
import type { MainPanelId } from '@deepseek-ai/dsh-client-ui-layout/client'
import type { SidebarPanelIconOwnerProps } from '@deepseek-ai/dsh-client-ui-sidebar/client'
import { createElement } from 'react'
import { IconLayersOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { SkillsMarket } from './SkillsMarket.tsx'
import { en, zh } from './locales.ts'
import { fetchTenantPlugins } from './plugin-source.ts'
import type { AgentPresetEntry, PluginEntry } from './skills-store.ts'

declare module '@deepseek-ai/dsh-client-ui-slots/client' {
  interface LocaleNamespaceMap {
    /** 元枢市场面板与侧栏入口文案。 */
    'yuanshu.skills': keyof typeof en
  }
}

/** 只需要槽位、文案与面板选择服务。 */
export const inject = ['slots', 'locale', 'layout']

/** 左侧栏元枢市场图标。 */
function SkillsIcon(props: SidebarPanelIconOwnerProps) {
  return createElement(IconLayersOutlineRegular, { size: props.size })
}

/**
 * 组装已安装插件页签数据源：合并宿主插件管理器清单与当前租户动态挂载的插件，只保留可用插件。
 * 缺少插件管理器服务时仍返回租户插件清单，市场其余页签不受影响。
 * @param ctx - 客户端上下文。
 * @returns 插件清单读取器。
 */
function pluginsLoader(ctx: Context): () => Promise<readonly PluginEntry[]> {
  return async () => {
    // 每次调用时再取 remote.pluginManager：remotes 插件可能在本插件之后才挂载，注册期捕获会拿到 undefined；
    // 按完整服务名读取，避免经由 remote 代理访问未 inject 的嵌套命名空间时被 Cordis 拒绝。
    const manager = ctx.get('remote.pluginManager') as {
      listBundles?: (options: Record<string, never>) => Promise<{
        ok: boolean
        value?: readonly {
          name: string
          version?: string
          enabled?: boolean
          installed?: boolean
          description?: string
        }[]
      }>
    } | undefined
    const [result, tenantPlugins] = await Promise.all([
      // 远程端点声明了 options 参数槽，必须显式传空对象；空参会报参数数量错误。
      manager?.listBundles === undefined ? Promise.resolve(undefined) : manager.listBundles({}),
      fetchTenantPlugins(),
    ])
    // 与设置页口径一致：profile 依赖或已选中的内置项才算已安装插件。
    const bundles: PluginEntry[] = result?.ok && result.value !== undefined
      ? result.value
        .filter(item => item.installed === true || item.enabled === true)
        .map(item => ({
          name: item.name,
          version: item.version ?? '',
          description: item.description ?? '',
          enabled: item.enabled === true,
        }))
      : []
    const names = new Set(bundles.map(entry => entry.name))
    for (const entry of tenantPlugins) {
      if (names.has(entry.name)) continue
      names.add(entry.name)
      bundles.push(entry)
    }
    return bundles
  }
}

/** 组装本机智能体预设读取器：读取宿主注册表，跳过加载失败的预设。 */
function agentPresetsLoader(ctx: Context): () => Promise<readonly AgentPresetEntry[]> {
  return async () => {
    // agentPresets 是独立的 dotted 服务，与设置页同一读取方式；同样延迟到调用时获取。
    const registry = ctx.get('remote.agentPresets') as {
      list?: () => Promise<{
        ok: boolean
        value?: { presets?: readonly { id: string; name?: string; description?: string; broken?: string }[] }
      }>
    } | undefined
    if (registry?.list === undefined) return []
    const result = await registry.list()
    const presets = result.ok ? result.value?.presets : undefined
    if (presets === undefined) return []
    return presets
      .filter(preset => preset.broken === undefined)
      .map(preset => ({
        id: preset.id,
        name: preset.name ?? preset.id,
        description: preset.description ?? '',
      }))
  }
}

/**
 * 挂载元枢市场主面板与侧栏入口。
 * @param ctx - 客户端上下文。
 */
export function apply(ctx: Context): void {
  const id = 'yuanshu-skills' as MainPanelId
  ctx.effect(() => ctx.locale.register('yuanshu.skills', { en, zh }), 'yuanshu-skills: locale')
  const t = ctx.locale.bind('yuanshu.skills')
  const loadPlugins = pluginsLoader(ctx)
  const loadAgentPresets = agentPresetsLoader(ctx)
  ctx.effect(function* () {
    yield ctx.slots.inject('main', () => ctx.slots.register({
      name: 'main',
      key: id,
      locale: 'yuanshu.skills',
      inject: () => ({ loadPlugins, loadAgentPresets }),
    }, SkillsMarket))
    yield ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
      name: 'sidebar.panellist',
      id,
      order: 17,
      locale: 'yuanshu.skills',
      label: () => t('skills.panel'),
    }, SkillsIcon))
  })
}
