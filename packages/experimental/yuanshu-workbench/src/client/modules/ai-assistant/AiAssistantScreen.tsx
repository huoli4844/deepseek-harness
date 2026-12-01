/** AI 助理页（导航项「ai-assistant」）：BOT 智能体上线前的占位页，
 * 展示研发中提示与未来预期效果与目标；上线后本页替换为真正的助理工作面。 */
import type { WorkbenchT } from '../../app/page-api.ts'
import css from '../../app/Workbench.module.css'

/** 渲染 AI 助理占位页。 */
export function AiAssistantScreen({ t }: { readonly t: WorkbenchT }) {
  const goals: readonly { readonly key: 'duty' | 'assignment' | 'outcome' | 'briefing' }[] = [
    { key: 'duty' }, { key: 'assignment' }, { key: 'outcome' }, { key: 'briefing' },
  ]
  return (
    <>
      {/* 研发中提示：与工作群占位同款的虚线状态卡。 */}
      <div className={css.groupPending} role="status">
        <p>{t('aiAssistant.pending')}</p>
      </div>
      <section className={css.card} aria-label={t('aiAssistant.goalsTitle')}>
        <h2>{t('aiAssistant.goalsTitle')}</h2>
        <p className={css.intro}>{t('aiAssistant.intro')}</p>
        <ul className={css.aiAssistantGoals}>
          {goals.map(goal => <li key={goal.key}>{t(`aiAssistant.goal.${goal.key}`)}</li>)}
        </ul>
      </section>
    </>
  )
}
