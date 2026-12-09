/** 有界只读任务调度：按空闲槽位推进、保持结果顺序，失败取消同组任务；不缓存数据或依赖 React。 */

/** 并发数固定受控；慢任务不会阻止其他槽位继续读取，取消后不启动新任务。 */
export async function boundedRead<T, R>(items: readonly T[], concurrency: number, signal: AbortSignal,
  read: (item: T, index: number, signal: AbortSignal) => Promise<R>): Promise<readonly R[]> {
  if (!Number.isInteger(concurrency) || concurrency < 1 || concurrency > 8) throw new Error('Invalid read concurrency')
  const controller = new AbortController(), combined = AbortSignal.any([signal, controller.signal])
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
  } catch (error) { controller.abort(); throw error }
}
