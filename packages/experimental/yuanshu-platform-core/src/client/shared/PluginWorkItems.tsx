/**
 * 业务插件提交到「我的工作」的事项列表：统一加载、受限、失败与空状态，
 * 点击事项或底部按钮打开对应业务工作台。
 *
 * 只负责展示与触发回调，不读取业务数据，也不依赖具体业务插件。
 */
import type { PluginWorkItem, PluginWorkItemTone } from '../my-work-contributions.ts'
import css from './plugin-work-items.module.css'

export type { PluginWorkItem, PluginWorkItemTone }

/** 插件事项列表的读取状态；受限与失败不伪装成空集合。 */
export type PluginWorkItemsState = 'loading' | 'ready' | 'denied' | 'failure'

/** 插件事项列表属性。 */
export interface PluginWorkItemsProps {
  readonly state: PluginWorkItemsState
  readonly items: readonly PluginWorkItem[]
  readonly summary?: string | undefined
  readonly maxItems?: number | undefined
  readonly loadingText?: string | undefined
  readonly emptyText?: string | undefined
  readonly deniedText?: string | undefined
  readonly failureText?: string | undefined
  readonly openLabel: string
  readonly onOpen?: (() => void) | undefined
}

/**
 * 渲染插件提交到「我的工作」的事项摘要与跳转入口。
 * @param props - 列表状态、事项、摘要说明与打开工作台回调。
 * @returns 事项列表或对应的加载、受限、失败、空状态。
 */
export function PluginWorkItems({
  state,
  items,
  summary,
  maxItems = 5,
  loadingText = '正在读取待处理事项……',
  emptyText = '当前没有分配给你的待处理事项。',
  deniedText = '当前账号无权查看该工作台事项，或登录状态已失效。',
  failureText = '事项读取失败，请稍后刷新重试。',
  openLabel,
  onOpen,
}: PluginWorkItemsProps) {
  if (state === 'loading') return <p className={css.state} role="status">{loadingText}</p>
  if (state === 'denied') return <p className={css.state} role="status">{deniedText}</p>
  if (state === 'failure') return <p className={css.state} role="alert">{failureText}</p>
  const visible = items.slice(0, maxItems)
  return (
    <div className={css.root}>
      {summary !== undefined && summary !== '' && <p className={css.summary}>{summary}</p>}
      {visible.length === 0
        ? <p className={css.state}>{emptyText}</p>
        : (
          <ul className={css.list}>
            {visible.map(item => (
              <li key={item.id}>
                <button type="button" className={css.item} disabled={onOpen === undefined}
                  onClick={() => { onOpen?.() }}>
                  <span className={css.itemHead}>
                    <strong className={css.itemTitle}>{item.title}</strong>
                    {item.status !== undefined && item.status !== '' && (
                      <span className={css.tag} data-tone={item.tone ?? 'neutral'}>{item.status}</span>
                    )}
                  </span>
                  {item.summary !== undefined && item.summary !== '' && <span className={css.itemSummary}>{item.summary}</span>}
                  {item.meta !== undefined && item.meta !== '' && <span className={css.itemMeta}>{item.meta}</span>}
                </button>
              </li>
            ))}
          </ul>
        )}
      {items.length > visible.length && <p className={css.more}>其余 {items.length - visible.length} 项请在对应工作台查看。</p>}
      <div className={css.footer}>
        <button type="button" className={css.openButton} disabled={onOpen === undefined}
          onClick={() => { onOpen?.() }}>{openLabel}</button>
      </div>
    </div>
  )
}
