/** 数字人默认工作区选择，只改变未来新建的数字人会话。 */
import { useEffect, useState, useSyncExternalStore } from 'react'
import { useLocaleText, type AssistantService } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { Avatar3dLocaleKey } from './locales.ts'
import css from './avatar-settings.module.css'

type Store = NonNullable<AssistantService['workspace']>

/** 打开设置即校验账号，无需先启动语音。 */
export function WorkspaceSettings({ assistant, store }: { assistant: AssistantService; store: Store }) {
  const revision = useSyncExternalStore(assistant.identity.subscribe, assistant.identity.getSnapshot)
  return <WorkspaceEditor key={revision} assistant={assistant} store={store} />
}

function WorkspaceEditor({ assistant, store }: { assistant: AssistantService; store: Store }) {
  const t = useLocaleText()
  const options = useSyncExternalStore(store.subscribe, store.snapshot)
  const [profile, setProfile] = useState<{ account: string; valid: () => boolean; pref: ReturnType<Store['read']> }>()
  const [issue, setIssue] = useState<Avatar3dLocaleKey | ''>('')
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    const valid = assistant.identityGuard()
    const load = async () => {
      try {
        const account = await assistant.account?.(AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]))
        if (!account || !valid()) throw new Error()
        if (!controller.signal.aborted) {
          setProfile({ account, valid, pref: store.read(account) })
          setIssue('')
        }
      } catch { if (!controller.signal.aborted) setIssue('workspace.loadError') }
    }
    void load()
    const sync = (event: StorageEvent) => {
      if (!event.key || event.key.startsWith('yuanshu.avatar.workspace.')) void load()
    }
    window.addEventListener('storage', sync)
    return () => { controller.abort(); window.removeEventListener('storage', sync) }
  }, [assistant, store, retry])
  if (!profile) return <div className={css.hint}>{issue ? t(issue) : t('workspace.loading')}
    {issue && <button type="button" className={css.removeButton} onClick={() => { setRetry(retry + 1) }}>{t('workspace.retry')}</button>}</div>
  const { account, pref: selected, valid } = profile
  const value = selected.target
  const id = value === 'dedicated' ? store.dedicated(account) : value
  const missing = id && value !== 'follow' && options.phase === 'ready' && !options.items.some(row => row.workspaceId === id)
  function save(pref: ReturnType<Store['read']>) {
    try {
      if (!valid()) throw new Error()
      store.save(account, pref)
      setProfile({ account, valid, pref })
      setIssue('')
    } catch { setIssue('workspace.saveError') }
  }
  return <div className={css.wake}>
    <h3 className={css.heading}>{t('workspace.heading')}</h3>
    <label className={css.label} htmlFor="yuanshu-avatar-workspace">{t('workspace.label')}</label>
    <select id="yuanshu-avatar-workspace" className={css.select} value={value}
      onChange={(event) => {
        save({ ...selected, target: event.target.value })
      }}>
      <option value="dedicated">{t('workspace.dedicated')}</option>
      <option value="follow">{t('workspace.follow')}</option>
      {missing && value !== 'dedicated' && <option value={value} disabled>{t('workspace.originalUnavailable')}</option>}
      {options.items.map(item => <option value={item.workspaceId} key={item.workspaceId}>{item.title || t('workspace.untitled')}</option>)}
    </select>
    <label className={css.option}><input type="checkbox" checked={selected.daily} onChange={(event) => {
      save({ ...selected, daily: event.target.checked })
    }} />{t('workspace.daily')}</label>
    <p className={css.hint}>{value === 'dedicated' && !id && t('workspace.dedicatedHint')}{t('workspace.changeHint')}</p>
    <label className={css.option}><input type="checkbox" checked={selected.sendToCurrent === true} onChange={(event) => {
      save({ ...selected, sendToCurrent: event.target.checked })
    }} />{t('workspace.sendToCurrent')}</label>
    {selected.sendToCurrent && <p className={css.hint}>{t('workspace.sendToCurrentHint')}</p>}
    {(issue || missing) && <p role="alert" className={css.hint}>{issue ? t(issue) : t('workspace.unavailable')}</p>}
  </div>
}
