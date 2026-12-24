/** 本地 SQLite 插件清单：记录每个员工已加载的租户插件版本与本地包路径。 */
import { chmodSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import type { CachedPlugin } from './plugin-sync.ts'

const SCHEMA_VERSION = 1

function text(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function integer(value: unknown): number {
  return typeof value === 'number' && Number.isSafeInteger(value) ? value : 0
}

function migrate(db: DatabaseSync): void {
  const row = db.prepare('PRAGMA user_version').get()
  const current = typeof row?.user_version === 'number' ? row.user_version : 0
  if (current === SCHEMA_VERSION) return
  if (current !== 0) throw new Error(`本地插件库版本不受当前工作台支持：${String(current)}`)
  db.exec(`
    BEGIN IMMEDIATE;
    CREATE TABLE tenant_plugins (
      tenant_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      plugin_id INTEGER NOT NULL,
      plugin_key TEXT NOT NULL,
      package_name TEXT NOT NULL,
      version_id INTEGER NOT NULL,
      version TEXT NOT NULL,
      sha256 TEXT NOT NULL,
      description TEXT NOT NULL,
      entry_id TEXT NOT NULL,
      dir TEXT NOT NULL,
      entry_path TEXT NOT NULL,
      updated_at INTEGER NOT NULL,
      PRIMARY KEY (tenant_id, user_id, plugin_id)
    ) STRICT;
    CREATE TABLE plugin_sync_state (
      tenant_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      synced_at INTEGER NOT NULL,
      PRIMARY KEY (tenant_id, user_id)
    ) STRICT;
    PRAGMA user_version=1;
    COMMIT;
  `)
}

/** 本地插件清单数据库；每次登录同步时打开并关闭，避免长期占用文件句柄。 */
export class PluginStore {
  private readonly db: DatabaseSync

  /**
   * @param path - SQLite 数据库路径；测试可传入 `:memory:` 或临时文件。
   */
  constructor(path: string) {
    if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true, mode: 0o700 })
    this.db = new DatabaseSync(path)
    try {
      this.db.exec('PRAGMA busy_timeout=3000')
      if (path !== ':memory:') chmodSync(path, 0o600)
      migrate(this.db)
    } catch (error) {
      this.db.close()
      throw error
    }
  }

  /**
   * 读取员工上次成功加载的插件清单。
   * @param tenant - 租户标识。
   * @param userId - 员工标识。
   * @returns 按插件标识排序的本地插件记录。
   */
  list(tenant: string, userId: string): readonly CachedPlugin[] {
    const rows = this.db.prepare(`SELECT plugin_id, plugin_key, package_name, version_id, version, sha256,
      description, entry_id, dir, entry_path FROM tenant_plugins
      WHERE tenant_id = ? AND user_id = ? ORDER BY plugin_id`).all(tenant, userId)
    const plugins: CachedPlugin[] = []
    for (const row of rows) {
      const pluginId = integer(row.plugin_id)
      const versionId = integer(row.version_id)
      const pluginKey = text(row.plugin_key)
      const packageName = text(row.package_name)
      const version = text(row.version)
      const entryId = text(row.entry_id)
      const dir = text(row.dir)
      const entryPath = text(row.entry_path)
      if (pluginId <= 0 || versionId <= 0 || pluginKey === '' || packageName === ''
        || version === '' || entryId === '' || dir === '' || entryPath === '') continue
      plugins.push({
        pluginId,
        pluginKey,
        versionId,
        version,
        packageName,
        description: text(row.description),
        dir,
        entryPath,
        sha256: text(row.sha256),
        entryId,
      })
    }
    return plugins
  }

  /**
   * 判断该员工是否至少完成过一次后台清单同步。
   * @param tenant - 租户标识。
   * @param userId - 员工标识。
   * @returns 存在同步记录时为 true。
   */
  hasSynced(tenant: string, userId: string): boolean {
    return this.db.prepare('SELECT 1 FROM plugin_sync_state WHERE tenant_id = ? AND user_id = ?')
      .get(tenant, userId) !== undefined
  }

  /**
   * 用本次生效清单替换员工本地记录，同时移除已不在清单中的插件绑定。
   * @param tenant - 租户标识。
   * @param userId - 员工标识。
   * @param plugins - 本次成功加载的插件。
   */
  replace(tenant: string, userId: string, plugins: readonly CachedPlugin[]): void {
    this.db.exec('BEGIN IMMEDIATE')
    try {
      const now = Date.now()
      this.db.prepare('DELETE FROM tenant_plugins WHERE tenant_id = ? AND user_id = ?').run(tenant, userId)
      const insert = this.db.prepare(`INSERT INTO tenant_plugins (
        tenant_id, user_id, plugin_id, plugin_key, package_name, version_id, version, sha256,
        description, entry_id, dir, entry_path, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      for (const plugin of plugins) {
        insert.run(tenant, userId, plugin.pluginId, plugin.pluginKey, plugin.packageName,
          plugin.versionId, plugin.version, plugin.sha256, plugin.description,
          plugin.entryId, plugin.dir, plugin.entryPath, now)
      }
      this.db.prepare(`INSERT INTO plugin_sync_state (tenant_id, user_id, synced_at) VALUES (?, ?, ?)
        ON CONFLICT(tenant_id, user_id) DO UPDATE SET synced_at = excluded.synced_at`).run(tenant, userId, now)
      this.db.exec('COMMIT')
    } catch (error) {
      this.db.exec('ROLLBACK')
      throw error
    }
  }

  /** 关闭数据库连接。 */
  close(): void {
    this.db.close()
  }
}

/**
 * 打开本地插件清单数据库。
 * @param pluginsDir - 插件缓存根目录，数据库位于其下 `plugins.sqlite`。
 * @returns 已初始化的数据库访问对象。
 */
export function openPluginStore(pluginsDir: string): PluginStore {
  return new PluginStore(join(pluginsDir, 'plugins.sqlite'))
}
