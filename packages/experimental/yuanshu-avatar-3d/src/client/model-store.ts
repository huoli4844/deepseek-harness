/** 导入形象的本机存储：存类型加文件字节，不访问网络、账号或后台接口。 */
import { AVATAR_IDB_KEY, AVATAR_IDB_NAME, AVATAR_IDB_STORE, type AvatarModelData } from './avatar-model.ts'

const dbVersion = 1

/** 打开本机数据库；存储不可用或被拒绝时抛错，由容器降级为会话内临时形象。 */
function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') { reject(new Error('当前环境不支持本地存储')); return }
    const request = indexedDB.open(AVATAR_IDB_NAME, dbVersion)
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(AVATAR_IDB_STORE)) {
        request.result.createObjectStore(AVATAR_IDB_STORE)
      }
    }
    request.onsuccess = () => { resolve(request.result) }
    request.onerror = () => { reject(request.error ?? new Error('本地存储打开失败')) }
  })
}

/** 单次事务内执行读写；成功即关闭连接，避免占用句柄。 */
function runTransaction<T>(mode: IDBTransactionMode, operation: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return openDatabase().then(database => new Promise<T>((resolve, reject) => {
    const transaction = database.transaction(AVATAR_IDB_STORE, mode)
    const request = operation(transaction.objectStore(AVATAR_IDB_STORE))
    request.onsuccess = () => { resolve(request.result); database.close() }
    request.onerror = () => { reject(request.error ?? new Error('本地存储读写失败')); database.close() }
  }))
}

/** 保存导入的形象（VRM 模型或 2D 立绘）；覆盖上一次导入，只保留当前形象。 */
export function saveAvatarModel(data: AvatarModelData): Promise<void> {
  return runTransaction('readwrite', store => store.put(data, AVATAR_IDB_KEY)).then(() => {})
}

/** 读取已导入的形象字节；从未导入或存储不可用时返回 undefined。 */
export function loadAvatarModel(): Promise<AvatarModelData | undefined> {
  return runTransaction<unknown>('readonly', store => store.get(AVATAR_IDB_KEY))
    .then(normalizeModelData)
    .catch(() => undefined)
}

/** 兼容旧版存储：裸 ArrayBuffer 视为 VRM；带 kind 字段的对象按存储结构校验后返回。 */
function normalizeModelData(value: unknown): AvatarModelData | undefined {
  if (value instanceof ArrayBuffer) return { kind: 'vrm', bytes: value }
  if (typeof value !== 'object' || value === null) return undefined
  const record = value as Record<string, unknown>
  if ((record.kind === 'vrm' || record.kind === 'image') && record.bytes instanceof ArrayBuffer) {
    return { kind: record.kind, bytes: record.bytes }
  }
  return undefined
}

/** 清除已导入的形象；清除失败不阻断界面，下次导入会覆盖。 */
export function clearAvatarModel(): Promise<void> {
  return runTransaction('readwrite', store => store.delete(AVATAR_IDB_KEY)).then(() => {})
}
