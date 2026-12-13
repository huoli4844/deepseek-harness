/** 数字人默认工作区选择，只改变未来新建的数字人会话。 */
import { useEffect, useState, useSyncExternalStore } from 'react'
import type { AssistantService } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import css from './avatar-settings.module.css'

type Store = NonNullable<AssistantService['workspace']>

/** 打开设置即校验账号，无需先启动语音。 */
export function WorkspaceSettings({ assistant, store }: { assistant: AssistantService; store: Store }) {
  const revision = useSyncExternalStore(assistant.identity.subscribe, assistant.identity.getSnapshot)
  return <WorkspaceEditor key={revision} assistant={assistant} store={store} />
}

function WorkspaceEditor({ assistant, store }: { assistant: AssistantService; store: Store }) {
  const options = useSyncExternalStore(store.subscribe, store.snapshot)
  const [profile, setProfile] = useState<{ account: string; valid: () => boolean; pref: ReturnType<Store['read']> }>()
  const [issue, setIssue] = useState('')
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
      } catch { if (!controller.signal.aborted) setIssue('无法读取工作区设置，请检查登录状态') }
    }
    void load()
    const sync = (event: StorageEvent) => {
      if (!event.key || event.key.startsWith('yuanshu.avatar.workspace.')) void load()
    }
    window.addEventListener('storage', sync)
    return () => { controller.abort(); window.removeEventListener('storage', sync) }
  }, [assistant, store, retry])
  if (!profile) return <div className={css.hint}>{issue || '正在读取工作区设置…'}
    {issue && <button type="button" className={css.removeButton} onClick={() => { setRetry(retry + 1) }}>重试</button>}</div>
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
    } catch { setIssue('未保存，请检查登录状态和本机存储权限') }
  }
  return <div className={css.wake}>
    <h3 className={css.heading}>工作区与会话</h3>
    <label className={css.label} htmlFor="yuanshu-avatar-workspace">数字人默认工作区</label>
    <select id="yuanshu-avatar-workspace" className={css.select} value={value}
      onChange={(event) => {
        save({ ...selected, target: event.target.value })
      }}>
      <option value="dedicated">数字人专属工作区（推荐）</option>
      <option value="follow">跟随当前工作区</option>
      {missing && value !== 'dedicated' && <option value={value} disabled>原工作区不可用</option>}
      {options.items.map(item => <option value={item.workspaceId} key={item.workspaceId}>{item.title || '未命名工作区'}</option>)}
    </select>
    <label className={css.option}><input type="checkbox" checked={selected.daily} onChange={(event) => {
      save({ ...selected, daily: event.target.checked })
    }} />每天首次语音对话新建会话（北京时间）</label>
    <p className={css.hint}>{value === 'dedicated' && !id && '首次使用语音时创建专属工作区。'}修改后下次对话生效，历史记录保留。</p>
    <label className={css.option}><input type="checkbox" checked={selected.sendToCurrent === true} onChange={(event) => {
      save({ ...selected, sendToCurrent: event.target.checked })
    }} />点击数字人时发送到当前对话</label>
    {selected.sendToCurrent && <p className={css.hint}>语音转成文字后直接发送到工作台当前对话。切换对话会停止发送。语音唤醒仍使用上方工作区。</p>}
    {(issue || missing) && <p role="alert" className={css.hint}>{issue || '工作区不可用，请重新选择。'}</p>}
  </div>
}
