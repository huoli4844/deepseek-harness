/**
 * 有界并发读取工具。
 * 只处理取消、并发槽位和结果顺序，不依赖 React、网络地址或业务模块。
 */

/** 按固定并发数读取项目，任一任务失败时取消同组任务。 */
export async function boundedRead<T, R>(items: readonly T[], concurrency: number, signal: AbortSignal,
  read: (item: T, index: number, signal: AbortSignal) => Promise<R>): Promise<readonly R[]> {
  if (!Number.isInteger(concurrency) || concurrency < 1 || concurrency > 8) throw new Error('Invalid read concurrency')
  const controller = new AbortController()
  const combined = AbortSignal.any([signal, controller.signal])
  const result: R[] = []
  let next = 0
  const worker = async () => {
    while (next < items.length) {
      combined.throwIfAborted()
      const index = next++
      const item = items[index]
      if (item === undefined) throw new Error('Invalid read item')
      result[index] = await read(item, index, combined)
      combined.throwIfAborted()
    }
  }
  try {
    combined.throwIfAborted()
    await Promise.all(Array.from({ length: Math.min(items.length, concurrency) }, worker))
    return result
  } catch (error) {
    controller.abort()
    throw error
  }
}
