/** 外观设置中的问答面板布局和自动开关。 */
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { useAssistantPreferences } from './assistant-preferences.ts'
import css from './SettingsDialog.module.css'

export function AssistantPanelSettings({ preferences, update, t }: ReturnType<typeof useAssistantPreferences> & {
  t: PropsLocale<'yuanshu.workbench'>['t']
}) {
  return <section className={css.section}>
    <h3 className={css.sectionTitle}>{t('conversation.railTitle')}</h3>
    <div className={css.options} role="group" aria-label={t('conversation.railTitle')}>
      {(['embedded', 'floating'] as const).map(mode => <button key={mode} type="button"
        className={mode === preferences.placement ? css.optionActive : css.option}
        aria-pressed={mode === preferences.placement} onClick={() => { update({ ...preferences, placement: mode }) }}>
        {t(`settings.assistant.${mode}`)}</button>)}
    </div>
    {(['closeOnKnowledge', 'openOnEdge', 'hideOnLeave'] as const).map(key => <label key={key} className={css.assistantCheck}>
      <input type="checkbox" checked={preferences[key]} onChange={(event) => { update({ ...preferences, [key]: event.target.checked }) }} />
      {t(`settings.assistant.${key}`)}
    </label>)}
  </section>
}
