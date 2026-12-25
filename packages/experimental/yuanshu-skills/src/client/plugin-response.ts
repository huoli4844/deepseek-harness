/** 元枢插件接口响应解析，在数据入口拒绝缺失或无效字段。 */
import type { PluginDetail, PluginList, PluginVersion, WorkbenchPlugin } from './plugin-model.ts'

/**
 * 读取外部 JSON 的字段。
 * @param value - 外部值。
 * @param key - 字段名。
 * @returns 字段值。
 */
export function pluginField(value: unknown, key: string): unknown {
  if (typeof value !== 'object' || value === null) return undefined
  const result: unknown = Reflect.get(value, key)
  return result
}

function stringField(value: unknown, key: string): string {
  const result = pluginField(value, key)
  if (typeof result !== 'string') throw new Error('后台插件响应字段无效：' + key)
  return result
}

function booleanField(value: unknown, key: string): boolean {
  const result = pluginField(value, key)
  if (typeof result !== 'boolean') throw new Error('后台插件响应字段无效：' + key)
  return result
}

/**
 * 读取后台生成的正整数标识。
 * @param value - 含 id 的响应对象。
 * @returns 标识的字符串表示。
 */
export function pluginId(value: unknown): string {
  const id = pluginField(value, 'id')
  if (typeof id === 'number' && Number.isSafeInteger(id) && id > 0) return String(id)
  if (typeof id === 'string' && /^[1-9]\d*$/u.test(id)) return id
  throw new Error('后台插件响应缺少有效标识')
}

function parsePlugin(value: unknown): WorkbenchPlugin {
  const scope = pluginField(value, 'scope')
  if (scope !== 'global' && scope !== 'tenant') throw new Error('后台插件发布范围无效')
  const tenantEnabled = pluginField(value, 'tenant_enabled')
  const platformShared = pluginField(value, 'platform_shared')
  const rawOwnerTenant = pluginField(value, 'owner_tenant_id')
  const ownerTenantId = typeof rawOwnerTenant === 'number' && Number.isSafeInteger(rawOwnerTenant) && rawOwnerTenant > 0
    ? String(rawOwnerTenant)
    : typeof rawOwnerTenant === 'string' && /^[1-9]\d*$/u.test(rawOwnerTenant) ? rawOwnerTenant : undefined
  return {
    id: pluginId(value), pluginKey: stringField(value, 'plugin_key'), name: stringField(value, 'name'), scope,
    category: stringField(value, 'category'), description: stringField(value, 'description'), icon: stringField(value, 'icon'),
    mandatory: booleanField(value, 'mandatory'), published: booleanField(value, 'published'),
    platformShared: typeof platformShared === 'boolean' ? platformShared : false, ownerTenantId,
    tenantEnabled: typeof tenantEnabled === 'boolean' ? tenantEnabled : undefined,
    allowedVersionRange: stringField(value, 'allowed_version_range'),
  }
}

function parseVersion(value: unknown, plugin: WorkbenchPlugin): PluginVersion {
  return {
    id: pluginId(value), pluginId: plugin.id, version: stringField(value, 'version'), filename: stringField(value, 'filename'),
    workbenchVersionRange: stringField(value, 'workbench_version_range'), releaseNotes: stringField(value, 'release_notes'),
    published: booleanField(value, 'published'), recommended: booleanField(value, 'is_recommended'),
  }
}

/**
 * 校验并读取管理列表。
 * @param data - 成功响应中的业务数据。
 * @returns 插件分页数据。
 */
export function parsePluginList(data: unknown): PluginList {
  const list = pluginField(data, 'list')
  const total = pluginField(data, 'total')
  if (!Array.isArray(list) || typeof total !== 'number' || !Number.isSafeInteger(total) || total < 0) {
    throw new Error('后台插件清单分页数据无效')
  }
  return { list: list.map(parsePlugin), total, platformAdmin: booleanField(data, 'platform_admin') }
}

/**
 * 校验并读取插件及版本详情。
 * @param data - 成功响应中的业务数据。
 * @returns 插件详情。
 */
export function parsePluginDetail(data: unknown): PluginDetail {
  const versions = pluginField(data, 'versions')
  if (!Array.isArray(versions)) throw new Error('后台插件版本清单无效')
  const plugin = parsePlugin(pluginField(data, 'plugin'))
  return { plugin, versions: versions.map(version => parseVersion(version, plugin)) }
}
