/**
 * 我的工作插件待办加载缓存：同一我的工作页面实例内按贡献 id 共享读取结果，
 * 概览区块与待办汇总页共用一次请求，切换页签不重复加载。
 *
 * 由 MyWorkPanel 持有并负责释放，不在模块级保存共享状态。
 */
import type {
  MyWorkContributionData,
  MyWorkContributionEntry,
} from '@deepseek-ai/dsh-yuanshu-platform-core/client'

/**
 * 判断我的工作贡献当前是否可见；可见性判断异常时按不可见处理。
 * @param contribution - 我的工作贡献条目。
 * @returns 可见时返回 true。
 */
export function isMyWorkContributionVisible(contribution: MyWorkContributionEntry): boolean {
  if (contribution.visible === undefined) return true
  try {
    return contribution.visible()
  } catch (_visibilityError) {
    // 可见性判断失败时隐藏该贡献，避免影响其他区块。
    return false
  }
}

/** 我的工作插件待办加载器。 */
export interface MyWorkContributionLoader {
  /**
   * 读取贡献的待办数据；已缓存时直接复用，同一贡献的并发调用共享同一请求。
   * @param contribution - 提供 items 数据源的贡献条目。
   * @returns 待办数据或失败状态。
   */
  load(contribution: MyWorkContributionEntry): Promise<MyWorkContributionData>
  /** 清空缓存并取消在途请求，供刷新后重新加载。 */
  invalidate(): void
  /** 释放当前请求并保持加载器可继续使用，供页面卸载清理。 */
  dispose(): void
}

/**
 * 创建我的工作插件待办加载缓存。
 * @returns 共享缓存的加载器实例。
 */
export function createMyWorkContributionLoader(): MyWorkContributionLoader {
  let generation = 0
  let controller = new AbortController()
  const resolved = new Map<string, MyWorkContributionData>()
  const inflight = new Map<string, Promise<MyWorkContributionData>>()
  const reset = (): void => {
    generation += 1
    controller.abort()
    controller = new AbortController()
    resolved.clear()
    inflight.clear()
  }
  return {
    load(contribution) {
      const items = contribution.items
      if (items === undefined) return Promise.resolve({ state: 'failure', items: [] })
      const cached = resolved.get(contribution.id)
      if (cached !== undefined) return Promise.resolve(cached)
      const pending = inflight.get(contribution.id)
      if (pending !== undefined) return pending
      const current = generation
      const signal = controller.signal
      const promise = new Promise<MyWorkContributionData>((resolve) => {
        Promise.resolve().then(() => items.load(signal)).then((data) => {
          if (current === generation) {
            resolved.set(contribution.id, data)
            inflight.delete(contribution.id)
          }
          resolve(data)
        }, (error: unknown) => {
          if (current === generation) {
            console.warn('[yuanshu] my-work contribution load failed', contribution.id,
              error instanceof Error ? error.name : 'unknown error')
            inflight.delete(contribution.id)
          }
          resolve({ state: 'failure', items: [] })
        })
      })
      inflight.set(contribution.id, promise)
      return promise
    },
    invalidate() { reset() },
    dispose() { reset() },
  }
}
