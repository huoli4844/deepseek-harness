/** 数字人唤醒词设置，编辑时保留当前生效的口令。 */
import { useId, useState, useSyncExternalStore } from 'react'
import type { AssistantService } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import css from './avatar-settings.module.css'

/** 显式保存或恢复默认值，不改变麦克风状态。 */
export function WakePhraseSettings({ store }: { readonly store: AssistantService['wakePhrase'] }) {
  const current = useSyncExternalStore(store.subscribe, store.getSnapshot)
  const [draft, edit] = useState<string>()
  const [error, setError] = useState<string>()
  const id = useId()
  function save(value: string) {
    const issue = store.save(value)
    setError(issue)
    if (!issue) edit(undefined)
  }
  return <div className={css.wake}>
    <label className={css.label} htmlFor={id}>语音唤醒词</label>
    <div className={css.wakeRow}>
      <input id={id} className={css.phrase} value={draft ?? current} aria-invalid={!!error}
        aria-describedby={`${id}-hint`} onChange={(event) => { edit(event.target.value); setError(undefined) }}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
            event.preventDefault()
            save(draft ?? current)
          }
        }} />
      <button type="button" className={css.importButton} disabled={draft === undefined || draft === current}
        onClick={() => { save(draft ?? current) }}>保存</button>
      <button type="button" className={css.removeButton} onClick={() => { save(store.defaultPhrase) }}>恢复默认</button>
    </div>
    <p id={`${id}-hint`} className={css.hint} aria-live="polite">
      {error ?? `当前为“${current}”。可输入 2 到 10 个汉字。数字人显示时默认使用麦克风在本机监听，可在工具栏关闭唤醒。`}
    </p>
  </div>
}
