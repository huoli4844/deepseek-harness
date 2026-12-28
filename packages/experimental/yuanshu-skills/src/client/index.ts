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
import type { AgentPresetEntry, PluginEntry } from './skills-store.ts'
import { isHangyuTenant } from '@deepseek-ai/dsh-yuanshu-platform-core/client'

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
 * 读取安装包内置插件包名；读取失败时按空集合处理，不影响已安装插件展示。
 * @returns 需要从已安装插件页签隐藏的包名集合。
 */
async function loadBuiltinPluginPackages(): Promise<ReadonlySet<string>> {
  const token = localStorage.getItem('workbench-client-token')
  if (!token) return new Set()
  try {
    const response = await fetch('/yuanshu-skills/builtin-plugins', {
      cache: 'no-store',
      headers: {
        authorization: `Bearer ${token}`,
        'X-Active-Tenant': localStorage.getItem('yuanshu-active-tenant') ?? '',
        accept: 'application/json',
      },
    })
    if (!response.ok) return new Set()
    const body: unknown = await response.json()
    const data = body !== null && typeof body === 'object' ? (body as { data?: unknown }).data : undefined
    const packages = data !== null && typeof data === 'object' ? (data as { packages?: unknown }).packages : undefined
    if (!Array.isArray(packages)) return new Set()
    return new Set(packages.filter((item): item is string => typeof item === 'string'))
  } catch (_error) {
    return new Set()
  }
}

/**
 * 读取后台下发并由租户运行时挂载的插件清单；读取失败时按空清单处理。
 * @returns 租户插件条目。
 */
async function loadTenantPlugins(): Promise<readonly PluginEntry[]> {
  const token = localStorage.getItem('workbench-client-token')
  if (!token) return []
  try {
    const response = await fetch('/yuanshu-tenant/state', {
      cache: 'no-store',
      headers: {
        authorization: `Bearer ${token}`,
        'X-Active-Tenant': localStorage.getItem('yuanshu-active-tenant') ?? '',
        accept: 'application/json',
      },
    })
    if (!response.ok) return []
    const body: unknown = await response.json()
    const data = body !== null && typeof body === 'object' ? (body as { data?: unknown }).data : undefined
    const plugins = data !== null && typeof data === 'object' ? (data as { plugins?: unknown }).plugins : undefined
    if (!Array.isArray(plugins)) return []
    return plugins.flatMap((entry) => {
      if (entry === null || typeof entry !== 'object') return []
      const record = entry as Record<string, unknown>
      if (typeof record.name !== 'string' || record.name.trim() === '') return []
      return [{
        name: record.name,
        version: typeof record.version === 'string' ? record.version : '',
        description: typeof record.description === 'string' ? record.description : '',
        enabled: record.enabled === true,
      }]
    }).sort((left, right) => left.name.localeCompare(right.name))
  } catch (_error) {
    return []
  }
}

/**
 * 组装已安装插件页签数据源：读取宿主插件管理器清单与租户运行时挂载清单，排除安装包内置插件，只保留可用插件。
 * 缺少插件管理器服务时仍可展示租户插件，市场其余页签不受影响。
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
          availability?: string
        }[]
      }>
    } | undefined
    const [result, builtin, tenantPlugins] = await Promise.all([
      manager?.listBundles === undefined
        ? Promise.resolve({ ok: false, value: undefined })
        : manager.listBundles({}),
      loadBuiltinPluginPackages(),
      loadTenantPlugins(),
    ])
    const entries: PluginEntry[] = []
    const seen = new Set<string>()
    if (result.ok && result.value !== undefined) {
      // 与设置页口径一致：profile 依赖或已选中的内置项才算已安装插件；安装包内置插件不在此页签展示。
      for (const item of result.value) {
        if ((item.installed !== true && item.enabled !== true)
          || item.availability === 'installation'
          || builtin.has(item.name)
          || seen.has(item.name)) continue
        seen.add(item.name)
        entries.push({
          name: item.name,
          version: item.version ?? '',
          description: item.description ?? '',
          enabled: item.enabled === true,
        })
      }
    }
    for (const item of tenantPlugins) {
      if (builtin.has(item.name) || seen.has(item.name)) continue
      seen.add(item.name)
      entries.push(item)
    }
    return entries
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
  if (isHangyuTenant()) return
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
