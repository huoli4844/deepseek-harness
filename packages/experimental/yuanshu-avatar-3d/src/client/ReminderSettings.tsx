/** 数字人待办偏好，切换选项即保存到当前员工的本机设置。 */
import { useSyncExternalStore } from 'react'
import { useLocaleText, type AssistantService } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { Avatar3dLocaleKey } from './locales.ts'
import css from './avatar-settings.module.css'

/** 语音播报和标题披露分别征得用户选择。 */
export function ReminderSettings({ channel }: { channel: AssistantService['reminders'] }) {
  const t = useLocaleText()
  const { preferences, error } = channel
  const p = useSyncExternalStore(preferences.subscribe, preferences.getSnapshot)
  const issue = useSyncExternalStore(error.subscribe, error.getSnapshot)
  if (!p) return <p className={css.hint}>{issue || t('reminder.loading')}</p>
  function toggle(key: Exclude<keyof NonNullable<typeof p>, 'from' | 'to'>, label: Avatar3dLocaleKey) {
    if (!p) return null
    return <label className={css.option}><input type="checkbox" checked={p[key]} onChange={(event) => {
      preferences.set({ ...p, [key]: event.target.checked,
        ...(!event.target.checked && (key === 'enabled' || key === 'speak') ? { speak: false, details: false } : {}) })
    }} />{t(label)}</label>
  }
  return <div className={css.wake} role="group" aria-label={t('section.proactive')}>
    {toggle('enabled', 'reminder.enabled')}
    <p className={css.hint}>{t('reminder.enabledHint')}</p>
    {p.enabled && <>
      <div className={css.wakeRow}>{toggle('added', 'reminder.added')}{toggle('soon', 'reminder.soon')}{toggle('overdue', 'reminder.overdue')}</div>
      <div className={css.wakeRow}>{toggle('speak', 'reminder.speak')}{p.speak && toggle('details', 'reminder.details')}</div>
      <div className={css.wakeRow}>{toggle('quiet', 'reminder.quiet')}
        {p.quiet && (['from', 'to'] as const).map(key => <label className={css.option} key={key}>
          {key === 'from' ? t('reminder.from') : t('reminder.to')}<input type="time" value={p[key]} onChange={(event) => {
            if (event.target.value) preferences.set({ ...p, [key]: event.target.value })
          }} /></label>)}
      </div>
      {p.quiet && p.from === p.to && <p className={css.hint}>{t('reminder.fullDay')}</p>}
    </>}
    {issue && <p role="status" className={css.hint}>{issue}</p>}
  </div>
}
