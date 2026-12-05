/** 本地 SQLite 版本化迁移：只维护当前来源与能力行，不存历史版本或凭据，不连接业务数据库。 */
import type { DatabaseSync } from 'node:sqlite'

/** 初始化本地缓存结构；版本不兼容时拒绝覆盖未来版本。 */
export function migrateCatalog(db: DatabaseSync): void {
  const version = db.prepare('PRAGMA user_version').get()?.user_version
  if (version !== 0 && version !== 1) throw new Error('本地能力库版本不受当前工作台支持')
  db.exec(`
    PRAGMA foreign_keys=ON;
    PRAGMA secure_delete=ON;
    BEGIN IMMEDIATE;
    CREATE TABLE IF NOT EXISTS catalog_sources (
      source_key TEXT PRIMARY KEY,
      checked_at INTEGER NOT NULL,
      etag TEXT,
      last_modified TEXT,
      document_json TEXT NOT NULL CHECK(json_valid(document_json))
    );
    CREATE TABLE IF NOT EXISTS catalog_capabilities (
      source_key TEXT NOT NULL REFERENCES catalog_sources(source_key) ON DELETE CASCADE,
      capability_key TEXT NOT NULL,
      kind TEXT NOT NULL CHECK(kind IN ('rest','mcp')),
      name TEXT NOT NULL,
      method TEXT NOT NULL,
      path TEXT NOT NULL,
      summary TEXT NOT NULL,
      tag TEXT NOT NULL,
      permission TEXT,
      search_text TEXT NOT NULL,
      detail_json TEXT NOT NULL CHECK(json_valid(detail_json)),
      PRIMARY KEY(source_key,capability_key)
    );
    CREATE INDEX IF NOT EXISTS catalog_method ON catalog_capabilities(source_key,method);
    CREATE INDEX IF NOT EXISTS catalog_name ON catalog_capabilities(source_key,name);
    CREATE INDEX IF NOT EXISTS catalog_path ON catalog_capabilities(source_key,path);
    PRAGMA user_version=1;
    COMMIT;
  `)
}
