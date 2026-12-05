/** 能力目录持久化：事务替换最新快照，SQL 参数化筛选，不保存身份凭证或执行远端动作。 */
import { DatabaseSync } from 'node:sqlite'
import { mkdirSync, chmodSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { migrateCatalog } from './schema.ts'
import type { CapabilityEntry, CatalogDatabaseHealth, CatalogPersistence, CatalogSnapshot } from './model.ts'

/** 数据库由注册它的插件作用域持有并关闭；默认位于当前 DSH 用户目录。 */
export class CapabilityCatalogStore implements CatalogPersistence {
  private readonly db: DatabaseSync
  constructor(path = join(process.env.DSH_HOME ?? join(homedir(), '.dsh'), 'yuanshu-workbench', 'capabilities.sqlite')) {
    if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true, mode: 0o700 })
    this.db = new DatabaseSync(path)
    try {
      this.db.exec('PRAGMA busy_timeout=3000')
      if (path !== ':memory:') chmodSync(path, 0o600)
      migrateCatalog(this.db)
    } catch (error) { this.db.close(); throw error }
  }
  /** 检查实际连接及两张能力表可读；已关闭、损坏或版本异常均不报告成功。 */
  health(): CatalogDatabaseHealth {
    try {
      const version = this.db.prepare('PRAGMA user_version').get()?.user_version
      this.db.prepare('SELECT source_key FROM catalog_sources LIMIT 1').get()
      this.db.prepare('SELECT capability_key FROM catalog_capabilities LIMIT 1').get()
      return { connected: version === 1, schemaVersion: typeof version === 'number' ? version : null }
    } catch { return { connected: false, schemaVersion: null } }
  }
  /** 当前来源的最后成功验证定义；使用方负责检查新鲜度，不能凭缓存授予权限。 */
  read(source: string): CatalogSnapshot | undefined {
    const row = this.db.prepare('SELECT * FROM catalog_sources WHERE source_key=?').get(source)
    if (!row) return
    return { checkedAt: Number(row.checked_at), etag: typeof row.etag === 'string' ? row.etag : null,
      modified: typeof row.last_modified === 'string' ? row.last_modified : null,
      document: JSON.parse(String(row.document_json)) }
  }
  /** 云端确认未变化时只更新验证时间，避免重写全部定义。 */
  touch(source: string, checkedAt: number): void {
    this.db.prepare('UPDATE catalog_sources SET checked_at=? WHERE source_key=?').run(checkedAt, source)
  }
  /** 成功刷新时同事务删除旧能力，失败回滚，不留下半份目录或多版快照。 */
  replace(source: string, snapshot: CatalogSnapshot, entries: readonly CapabilityEntry[]): void {
    this.db.exec('BEGIN IMMEDIATE')
    try {
      this.db.prepare('INSERT OR REPLACE INTO catalog_sources VALUES(?,?,?,?,?)').run(
        source, snapshot.checkedAt, snapshot.etag, snapshot.modified, JSON.stringify(snapshot.document))
      this.db.prepare('DELETE FROM catalog_capabilities WHERE source_key=?').run(source)
      const insert = this.db.prepare('INSERT INTO catalog_capabilities VALUES(?,?,?,?,?,?,?,?,?,?,?)')
      for (const entry of entries) insert.run(source, entry.key, entry.kind, entry.name, entry.method, entry.path,
        entry.summary, entry.tag, entry.permission,
        `${entry.name} ${entry.method} ${entry.path} ${entry.summary} ${entry.tag}`.normalize('NFKC').toLowerCase(), JSON.stringify(entry.detail))
      this.db.exec('COMMIT')
    } catch (error) { this.db.exec('ROLLBACK'); throw error }
  }
  /** 仅在模型选中能力后读取完整定义，不将详情加载到摘要列表。 */
  detail(source: string, key: string): unknown {
    const row = this.db.prepare('SELECT detail_json FROM catalog_capabilities WHERE source_key=? AND capability_key=?').get(source, key)
    return row ? JSON.parse(String(row.detail_json)) : undefined
  }
  /** 按中文词和方法先在库中筛选，详情由宿主选择后返回，SQL 通配符按字面量处理。 */
  entries(source: string, query: string, method?: string, anyTerm = false): readonly CapabilityEntry[] {
    const words = query.normalize('NFKC').trim().toLowerCase().split(/\s+/u).filter(Boolean)
    const conditions = words.map(() => "search_text LIKE ? ESCAPE '\\'")
    const sql = `SELECT capability_key,kind,name,method,path,summary,tag,permission FROM catalog_capabilities WHERE source_key=?${method ? ' AND method=?' : ''}${conditions.length ? ` AND (${conditions.join(anyTerm ? ' OR ' : ' AND ')})` : ''} ORDER BY capability_key`
    const params = [source, ...(method ? [method] : []), ...words.map(word => `%${word.replace(/[\\%_]/gu, '\\$&')}%`)]
    return this.db.prepare(sql).all(...params).map(row => ({ key: String(row.capability_key), kind: row.kind === 'mcp' ? 'mcp' : 'rest',
      name: String(row.name), method: String(row.method), path: String(row.path), summary: String(row.summary), tag: String(row.tag),
      permission: typeof row.permission === 'string' ? row.permission : null, detail: undefined }))
  }
  /** 释放连接；插件卸载后不得继续查询。 */
  close(): void { this.db.close() }
}
