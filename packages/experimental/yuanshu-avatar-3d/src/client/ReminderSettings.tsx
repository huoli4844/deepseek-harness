/** 数字人待办偏好，切换选项即保存到当前员工的本机设置。 */
import { useSyncExternalStore } from 'react'
import type { AssistantService } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import css from './avatar-settings.module.css'

/** 语音播报和标题披露分别征得用户选择。 */
export function ReminderSettings({ channel }: { channel: AssistantService['reminders'] }) {
  const { preferences, error } = channel
  const p = useSyncExternalStore(preferences.subscribe, preferences.getSnapshot)
  const issue = useSyncExternalStore(error.subscribe, error.getSnapshot)
  if (!p) return <p className={css.hint}>{issue || '正在读取主动提醒设置…'}</p>
  function toggle(key: Exclude<keyof NonNullable<typeof p>, 'from' | 'to'>, label: string) {
    if (!p) return null
    return <label className={css.option}><input type="checkbox" checked={p[key]} onChange={(event) => {
      preferences.set({ ...p, [key]: event.target.checked,
        ...(!event.target.checked && (key === 'enabled' || key === 'speak') ? { speak: false, details: false } : {}) })
    }} />{label}</label>
  }
  return <div className={css.wake} role="group" aria-label="主动助理">
    {toggle('enabled', '主动提醒待办')}
    <p className={css.hint}>启动后汇总一次未完成事项，之后每分钟检查待办变化。无需开启麦克风。</p>
    {p.enabled && <>
      <div className={css.wakeRow}>{toggle('added', '新增')}{toggle('soon', '24 小时内到期')}{toggle('overdue', '已逾期')}</div>
      <div className={css.wakeRow}>{toggle('speak', '语音播报数量')}{p.speak && toggle('details', '同时读出首条待办标题')}</div>
      <div className={css.wakeRow}>{toggle('quiet', '免打扰（北京时间）')}
        {p.quiet && (['from', 'to'] as const).map(key => <label className={css.option} key={key}>
          {key === 'from' ? '从' : '到'}<input type="time" value={p[key]} onChange={(event) => {
            if (event.target.value) preferences.set({ ...p, [key]: event.target.value })
          }} /></label>)}
      </div>
      {p.quiet && p.from === p.to && <p className={css.hint}>开始和结束时间相同，全天免打扰。</p>}
    </>}
    {issue && <p role="status" className={css.hint}>{issue}</p>}
  </div>
}
