/** 紧凑概览布局：统计或页签与少量操作共享一行；仅负责排列，不读取数据或管理状态。 */
import type { ReactNode } from 'react'
import css from './compact-overview.module.css'

/** 宽屏并排、窄屏自然换行，统计内容不被操作按钮挤出边界。 */
export function CompactOverview({ children, actions }: {
  readonly children: ReactNode
  readonly actions?: ReactNode
}) {
  return <div className={css.row}><div className={css.content}>{children}</div>
    {actions && <div className={css.actions}>{actions}</div>}
  </div>
}
