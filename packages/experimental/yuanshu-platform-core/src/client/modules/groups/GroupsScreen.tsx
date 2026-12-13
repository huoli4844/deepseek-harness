/** 协作群组（导航项「groups」/「team」）：占位提示 + 内嵌 DS Bot 对话面板。 */
import { useWorkbenchPage, type WorkbenchT } from '../../app/page-api.ts'
import { DsBotPanel } from './DsBotPanel.tsx'
import css from '../../app/Workbench.module.css'

/** 渲染协作群组页。 */
export function GroupsScreen({ t }: { readonly t: WorkbenchT }) {
  // 保留页面上下文注册：智能体上线后恢复群组功能时仍走同一页面状态。
  const { openBotTeam } = useWorkbenchPage()
  return (
    <div className={css.groupsScreen}>
      <div className={css.groupPending}>
        <p role="status">{t('groups.pendingNotice')}</p>
        <p>{t('groups.botTeamHint')}</p>
        <button type="button" className={css.groupPendingAction} onClick={openBotTeam}>
          {t('groups.openBotTeam')}
        </button>
      </div>
      <DsBotPanel t={t} />
    </div>
  )
}
