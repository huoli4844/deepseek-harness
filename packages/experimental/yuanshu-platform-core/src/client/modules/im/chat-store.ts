/** 聊天本地库：文件路径登记 + 会话消息快照缓存（服务端始终是权威数据源，本地库只做加速副本）。 */
import type { Line, SavedFileEntry, WindowState } from './model.ts'

const DB_NAME = 'yuanshu-im'
const DB_VERSION = 2
const FILES = 'files'
const MESSAGES = 'messages'
const META = 'meta'

/** 聊天文件夹配置的 localStorage 键；空值表示用系统下载目录。 */
export const CHAT_FOLDER_KEY = 'yuanshu-im-chat-folder'

/**
 * 读取聊天文件夹配置；存储不可用时回退为空（跟随系统下载目录）。
 * @returns 已配置的绝对路径，未配置返回空串。
 */
export function loadChatFolder(): string {
  try { return window.localStorage.getItem(CHAT_FOLDER_KEY) ?? '' } catch { return '' }
}

/**
 * 保存聊天文件夹配置；存储不可用时静默放弃（与平台 store 持久化同一容错哲学）。
 * @param value - 聊天文件夹绝对路径，空串表示清除配置。
 */
export function saveChatFolder(value: string): void {
  try {
    if (value === '') window.localStorage.removeItem(CHAT_FOLDER_KEY)
    else window.localStorage.setItem(CHAT_FOLDER_KEY, value)
  } catch { /* 配额或隐私模式下放弃持久化，不影响下载主链路 */ }
}

/** 原生保存请求：与 ui-file-actions 的请求结构同形，read 携带已鉴权的字节流。 */
export interface NativeSaveSource {
  readonly url: string
  readonly name?: string
  readonly mediaType?: string
  readonly read?: (signal: AbortSignal) => Promise<Blob>
}

/** 原生保存结果：saved 时携带落盘绝对路径。 */
export type NativeSaveResult = { readonly status: 'cancelled' | 'requested' | 'saved'; readonly path?: string }

/** 本机文件操作能力契约：与 ui-file-actions 的 FileActions 结构同形，鸭子类型判断避免跨层类型依赖。 */
export interface NativeFiles {
  readonly canSaveAs: boolean
  save(source: NativeSaveSource, mode: 'download' | 'saveAs',
    options?: { readonly directory?: string }): Promise<NativeSaveResult>
  /** 用系统默认应用打开已落盘的绝对路径；桌面端才有，缺省表示不支持。 */
  openPath?(path: string): Promise<{ ok: boolean; error?: string }>
}

/**
 * 鸭子类型探测宿主原生文件操作（桌面端才有）；Web 模式返回 undefined 走浏览器下载。
 * @param value - 注入的 fileActions，类型未知。
 * @returns 具备 save 与 canSaveAs 的原生实现，否则 undefined。
 */
export function nativeFiles(value: unknown): NativeFiles | undefined {
  if (typeof value !== 'object' || value === null) return undefined
  const candidate = value as Partial<NativeFiles>
  if (typeof candidate.save !== 'function' || typeof candidate.canSaveAs !== 'boolean') return undefined
  return candidate as NativeFiles
}

/** 打开本地登记库；IndexedDB 缺失（隐身模式、node 测试）时返回 undefined，调用方按无库降级。 */
function openRegistry(): Promise<IDBDatabase | undefined> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(undefined)
  return new Promise((resolve) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION)
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(FILES)) request.result.createObjectStore(FILES, { keyPath: 'message_id' })
      if (!request.result.objectStoreNames.contains(MESSAGES)) request.result.createObjectStore(MESSAGES, { keyPath: 'room_id' })
      if (!request.result.objectStoreNames.contains(META)) request.result.createObjectStore(META, { keyPath: 'key' })
    }
    request.onsuccess = () => { resolve(request.result) }
    request.onerror = () => { resolve(undefined) }
  })
}

/**
 * 登记一条已落盘的聊天文件：库中只存绝对路径与元数据，不存文件字节。
 * @param entry - 消息标识、所属会话、文件名与落盘绝对路径。
 * @returns 落库完成；存储不可用时静默跳过。
 */
export async function recordSavedFile(entry: SavedFileEntry): Promise<void> {
  const db = await openRegistry()
  if (db === undefined) return
  await new Promise<void>((resolve) => {
    const tx = db.transaction(FILES, 'readwrite')
    tx.objectStore(FILES).put(entry)
    tx.oncomplete = () => { resolve() }
    tx.onerror = () => { resolve() }
    tx.onabort = () => { resolve() }
  })
  db.close()
}

/**
 * 查询某条消息的本地文件路径。
 * @param messageId - 消息标识。
 * @returns 已落盘返回绝对路径，未登记或无库返回 undefined。
 */
export async function savedFilePath(messageId: string): Promise<string | undefined> {
  const db = await openRegistry()
  if (db === undefined) return undefined
  const path = await new Promise<string | undefined>((resolve) => {
    const tx = db.transaction(FILES, 'readonly')
    const request = tx.objectStore(FILES).get(messageId)
    request.onsuccess = () => {
      const value = request.result as Partial<SavedFileEntry> | undefined
      resolve(value?.path)
    }
    request.onerror = () => { resolve(undefined) }
  })
  db.close()
  return path
}

/**
 * 列出某会话全部已登记文件，供打开会话时恢复「已保存」标记。
 * @param roomId - 会话标识。
 * @returns 该会话的登记条目；无库返回空数组。
 */
export async function listSavedFiles(roomId: string): Promise<readonly SavedFileEntry[]> {
  const db = await openRegistry()
  if (db === undefined) return []
  const entries = await new Promise<readonly SavedFileEntry[]>((resolve) => {
    const tx = db.transaction(FILES, 'readonly')
    const request = tx.objectStore(FILES).getAll()
    request.onsuccess = () => {
      const rows = request.result as readonly SavedFileEntry[]
      resolve(rows.filter(row => row.room_id === roomId))
    }
    request.onerror = () => { resolve([]) }
  })
  db.close()
  return entries
}

/** 每个会话在本地快照里保留的最大消息条数，更早的历史仍按需向服务端游标拉取。 */
export const CACHE_ITEMS_LIMIT = 500

/**
 * 截断快照消息到上限，保留最新的尾部；纯函数便于单测。
 * @param items - 全量消息。
 * @param limit - 上限，缺省为 CACHE_ITEMS_LIMIT。
 * @returns 不超过上限的最新消息序列。
 */
export function capCachedItems<T>(items: readonly T[], limit = CACHE_ITEMS_LIMIT): readonly T[] {
  return items.length <= limit ? items : items.slice(items.length - limit)
}

/**
 * 读取某成员期快照作为增量同步起点，服务端确认后再展示。
 * @param roomId - 会话成员期标识。
 * @returns 可直接交给 mergePage 续水位的状态；无缓存或无库返回 undefined。
 */
export async function loadCachedState(roomId: string): Promise<WindowState | undefined> {
  const db = await openRegistry()
  if (db === undefined) return undefined
  const cached = await new Promise<WindowState | undefined>((resolve) => {
    const tx = db.transaction(MESSAGES, 'readonly')
    const request = tx.objectStore(MESSAGES).get(roomId)
    request.onsuccess = () => {
      const row = request.result as {
        readonly syncProtocol?: string
        readonly items?: readonly Line[]
        readonly next?: number
        readonly version?: number
      } | undefined
      if (row?.syncProtocol !== 'versioned' || typeof row.next !== 'number' || typeof row.version !== 'number'
        || !Array.isArray(row.items)) { resolve(undefined); return }
      resolve({ membership: roomId, version: row.version, next: row.next, items: row.items })
    }
    request.onerror = () => { resolve(undefined) }
  })
  db.close()
  return cached
}

/**
 * 把一次同步后的窗口状态写进本地快照（封顶保留最新 500 条）；写失败静默跳过。
 * @param roomId - 会话成员期标识。
 * @param state - 同步完成后的窗口状态。
 */
export async function saveCachedState(roomId: string, state: WindowState): Promise<void> {
  const db = await openRegistry()
  if (db === undefined) return
  await new Promise<void>((resolve) => {
    const tx = db.transaction(MESSAGES, 'readwrite')
    tx.objectStore(MESSAGES).put({ room_id: roomId, syncProtocol: 'versioned', next: state.next, version: state.version,
      items: capCachedItems(state.items), saved_at: Date.now() })
    tx.oncomplete = () => { resolve() }
    tx.onerror = () => { resolve() }
    tx.onabort = () => { resolve() }
  })
  db.close()
}

/** 清空本地消息快照；账号切换时由 ensureCacheOwner 调用，防止跨账号串数据。 */
export async function clearMessageCache(): Promise<void> {
  const db = await openRegistry()
  if (db === undefined) return
  await new Promise<void>((resolve) => {
    const tx = db.transaction(MESSAGES, 'readwrite')
    tx.objectStore(MESSAGES).clear()
    tx.oncomplete = () => { resolve() }
    tx.onerror = () => { resolve() }
    tx.onabort = () => { resolve() }
  })
  db.close()
}

/**
 * 账号归属守卫：首次记录当前用户；换账号打开面板时清空消息快照再重新归属。
 * @param userId - 当前登录用户标识。
 */
export async function ensureCacheOwner(userId: number): Promise<void> {
  const db = await openRegistry()
  if (db === undefined) return
  const previous = await new Promise<number | undefined>((resolve) => {
    const tx = db.transaction(META, 'readonly')
    const request = tx.objectStore(META).get('owner')
    request.onsuccess = () => {
      const row = request.result as { readonly user_id?: number } | undefined
      resolve(typeof row?.user_id === 'number' ? row.user_id : undefined)
    }
    request.onerror = () => { resolve(undefined) }
  })
  if (previous === userId) { db.close(); return }
  if (previous !== undefined) await new Promise<void>((resolve) => {
    const tx = db.transaction(MESSAGES, 'readwrite')
    tx.objectStore(MESSAGES).clear()
    tx.oncomplete = () => { resolve() }
    tx.onerror = () => { resolve() }
    tx.onabort = () => { resolve() }
  })
  await new Promise<void>((resolve) => {
    const tx = db.transaction(META, 'readwrite')
    tx.objectStore(META).put({ key: 'owner', user_id: userId })
    tx.oncomplete = () => { resolve() }
    tx.onerror = () => { resolve() }
    tx.onabort = () => { resolve() }
  })
  db.close()
}
