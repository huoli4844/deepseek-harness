/** 财务列表空态：说明无数据或筛选无结果，并提供清除筛选入口。 */
import css from './finance-center.module.css'

/** 展示空态说明与可选操作按钮。 */
export function FinanceEmptyState({ message, actionLabel, onAction, tone = 'status' }: {
  readonly message: string
  readonly actionLabel?: string | undefined
  readonly onAction?: (() => void) | undefined
  readonly tone?: 'status' | 'alert' | undefined
}) {
  return <div className={css.emptyState} role={tone}>
    <p>{message}</p>
    {actionLabel !== undefined && onAction !== undefined && <button type="button"
      className={css.auxButton} onClick={onAction}>{actionLabel}</button>}
  </div>
}
