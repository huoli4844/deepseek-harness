/** 协作群组（导航项「groups」/「team」）：岗位 AI 智能体上线前整页展示等待提示，原有群组交互暂不启用。 */
import { useWorkbenchPage, type WorkbenchT } from '../../app/page-api.ts'
import css from '../../app/Workbench.module.css'

/** 渲染协作群组页（等待岗位 AI 智能体上线）。 */
export function GroupsScreen({ t }: { readonly t: WorkbenchT }) {
  // 保留页面上下文注册：智能体上线后恢复群组功能时仍走同一页面状态。
  useWorkbenchPage()
  return (
    <div className={css.groupPending} role="status">
      <p>{t('groups.pendingNotice')}</p>
    </div>
  )
}
