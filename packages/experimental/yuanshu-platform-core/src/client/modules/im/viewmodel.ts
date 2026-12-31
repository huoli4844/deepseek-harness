/** 合并同一成员期内的连续消息，撤回时重建可见区间，不依赖网络或组件。 */
import type { Line, WindowState } from './model.ts'

/**
 * 校验分页进度与可见范围，禁止把另一次入群的缓存带到本次。
 * @param membership - 当前成员关系的标识。
 * @param current - 上一页同步后的本地消息窗口，首次加载时为空。
 * @param page - 服务端返回的本页消息和游标。
 * @returns 去重且按消息序号排列的新窗口。
 */
export function mergePage(membership: string, current: WindowState | undefined, page: {
  readonly membership_id: string
  readonly next_seq: number
  readonly version: number
  readonly reset: boolean
  readonly has_more: boolean
  readonly items: readonly Line[]
}): WindowState {
  if (page.membership_id !== membership || (current && current.membership !== membership)) throw new Error('membership')
  const previous = page.reset ? undefined : current
  let seq = previous?.next ?? page.next_seq - page.items.length
  for (const item of page.items) if (item.seq !== ++seq) throw new Error('gap')
  if (seq !== page.next_seq || (page.has_more && !page.items.length)) throw new Error('cursor')
  return { membership, version: page.version, next: seq, items: [...(previous?.items ?? []), ...page.items] }
}
