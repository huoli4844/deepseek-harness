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

declare module '@deepseek-ai/dsh-client-ui-slots/client' {
  interface LocaleNamespaceMap {
    /** 元枢市场面板与侧栏入口文案。 */
    'yuanshu.skills': keyof typeof en
  }
}

/** 只需要槽位、文案与面板选择服务。 */
export const inject = ['slots', 'locale', 'layout']

/** 租户运行时状态接口：返回当前登录租户已挂载的插件列表。 */
const TENANT_STATE = '/yuanshu-tenant/state'

function recordOf(value: unknown): Record<string, unknown> | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined
}

/** 读取当前租户运行时挂载的插件，供已安装插件页签展示与上传；未启用或失败时返回空列表。 */
async function tenantPlugins(): Promise<readonly PluginEntry[]> {
  if (typeof localStorage === 'undefined') return []
  const token = localStorage.getItem('workbench-client-token') ?? ''
  if (token === '') return []
  const headers: Record<string, string> = { authorization: `Bearer ${token}` }
  const tenant = localStorage.getItem('yuanshu-active-tenant') ?? ''
  if (tenant !== '') headers['X-Active-Tenant'] = tenant
  let response: Response
  try {
    response = await fetch(TENANT_STATE, { headers, credentials: 'same-origin' })
  } catch (_networkError) {
    // 租户运行时尚未激活或不可用时只展示本机插件清单。
    return []
  }
  if (!response.ok) return []
  let body: unknown
  try {
    body = await response.json()
  } catch (_invalidJson) {
    // 非 JSON 响应不影响本机插件清单加载。
    return []
  }
  const data = recordOf(recordOf(body)?.data)
  const rows = [
    ...(Array.isArray(data?.plugins) ? data.plugins : []),
    ...(Array.isArray(data?.available) ? data.available : []),
  ]
  const entries: PluginEntry[] = []
  const seen = new Set<string>()
  for (const row of rows) {
    const record = recordOf(row)
    if (record === undefined) continue
    const name = typeof record.name === 'string' ? record.name.trim() : ''
    if (name === '' || seen.has(name)) continue
    seen.add(name)
    entries.push({
      name,
      version: typeof record.version === 'string' ? record.version : '',
      description: typeof record.description === 'string' ? record.description : '',
      enabled: true,
    })
  }
  return entries
}

/** 左侧栏元枢市场图标。 */
function SkillsIcon(props: SidebarPanelIconOwnerProps) {
  return createElement(IconLayersOutlineRegular, { size: props.size })
}

/**
 * 组装已安装插件页签数据源：读取宿主插件管理器清单，只保留可用插件。
 * 缺少插件管理器服务时返回空清单，市场其余页签不受影响。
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
    let bundles: readonly PluginEntry[] = []
    if (manager?.listBundles !== undefined) {
      // 远程端点声明了 options 参数槽，必须显式传空对象；空参会报参数数量错误。
      const result = await manager.listBundles({})
      if (result.ok && result.value !== undefined) {
        // 与设置页口径一致：profile 依赖或已选中的内置项才算已安装插件。
        bundles = result.value
          .filter(item => item.installed === true || item.enabled === true)
          .map(item => ({
            name: item.name,
            version: item.version ?? '',
            description: item.description ?? '',
            enabled: item.enabled === true,
          }))
      }
    }
    const mounted = await tenantPlugins()
    const names = new Set(bundles.map(item => item.name))
    return [...bundles, ...mounted.filter(item => !names.has(item.name))]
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
