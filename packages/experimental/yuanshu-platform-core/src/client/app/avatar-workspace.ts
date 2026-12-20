/** 数字人会话的工作区选择与本机偏好。目录注册沿用原生工作区服务。 */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import type { WorkspaceId } from '@deepseek-ai/dsh-api-workspace-controller/client'
import { resolveWorkbenchTranslate } from '../shared/workbench-text.ts'
import { currentWindowMode } from './desktop-window-mode.ts'

/** 专属工作区首次使用时创建，固定工作区按标识引用。 */
export interface VoicePreference { target: string; daily: boolean; sendToCurrent?: boolean }

const key = (account: string) => `yuanshu.avatar.workspace.${account}`

/** 以北京时间划分每日会话，同一工作区连续追问复用同一条记录。 */
export function voiceKey(account: string, id: string, daily: boolean, now = Date.now()) {
  const period = daily ? new Date(now + 28800000).toISOString().slice(0, 10) : 'continuous'
  return `${account}:avatar-voice:${encodeURIComponent(id)}:${period}`
}

/** 设置和语音入口共用同一份员工偏好。 */
export function avatarWorkspace(ctx: Context) {
  const t = resolveWorkbenchTranslate(ctx.get('locale')?.bind('yuanshu.workbench'))
  const unavailable = () => Object.assign(new Error(t('avatar.wake.chooseWorkspace')), { stage: 'workspace' })
  const snapshot = () => ctx.workspaces.list.getSnapshot()
  function selected() {
    if (currentWindowMode() === 'pet' || ctx.layout.panelInfo.getSnapshot().activePanelId !== null) return undefined
    const list = snapshot()
    const rows = Object.values(ctx.sessions.list.getSnapshot().byId).filter(row => (row.retainedBy.mainView ?? 0) > 0)
    const row = rows[0]
    if (rows.length !== 1 || !row || row.origin === 'side' || row.origin === 'subagent' || list.phase !== 'ready'
      || list.state === 'error' || list.archivedSessionIds.includes(row.id)) return undefined
    const workspace = list.items.find(item => item.sessionIds.includes(row.id))
    return workspace && { workspace: workspace.workspaceId, session: row.id }
  }
  // 在点击时固定本窗口的真实主会话，切走后即使再切回也丢弃本次录音。
  function capture(signal: AbortSignal) {
    const initial = selected()
    let changed = false
    const valid = () => {
      const next = selected()
      return !changed && !signal.aborted && !!initial && next?.session === initial.session && next.workspace === initial.workspace
    }
    if (initial) {
      const check = () => { if (!valid()) changed = true }
      const off = [ctx.sessions.retainInfo(initial.session).subscribe(check), ctx.layout.panelInfo.subscribe(check),
        ctx.workspaces.list.subscribe(check)]
      signal.addEventListener('abort', () => { for (const stop of off) stop() }, { once: true })
    }
    return { session: initial?.session, valid }
  }
  function read(account: string): VoicePreference {
    const raw = localStorage.getItem(key(account))
    if (raw === null) return { target: 'dedicated', daily: false }
    const value = JSON.parse(raw) as VoicePreference
    if (!value.target || typeof value.target !== 'string' || typeof value.daily !== 'boolean') throw unavailable()
    return value
  }
  function save(account: string, value: VoicePreference) {
    if (!/^\d+:\d+$/u.test(account)) throw unavailable()
    localStorage.setItem(key(account), JSON.stringify(value))
  }
  async function resolve(account: string, valid: () => boolean) {
    try {
      const pref = read(account)
      const list = snapshot()
      if (!valid() || list.phase !== 'ready' || list.state === 'error') throw unavailable()
      let id: WorkspaceId | undefined
      const dedicatedKey = `${key(account)}.dedicated`
      if (pref.target === 'dedicated' && !localStorage.getItem(dedicatedKey)) {
        if (!/^\d+:\d+$/u.test(account)) throw unavailable()
        const name = `数字人助理-${account.replace(':', '-')}`
        const root = await ctx.uiWorkspace.listDirectory()
        if (!valid()) throw unavailable()
        const path = root.entries.find(row => row.name === name)?.path ?? await ctx.uiWorkspace.createDirectory(root.path, name)
        if (!valid()) throw unavailable()
        id = (await ctx.workspaces.create({ path })).workspaceId
        if (!valid()) throw unavailable()
        localStorage.setItem(dedicatedKey, id)
      } else if (pref.target === 'follow') {
        id = selected()?.workspace
      } else {
        const target = pref.target === 'dedicated' ? localStorage.getItem(dedicatedKey) : pref.target
        id = list.items.find(row => row.workspaceId === target)?.workspaceId
      }
      if (!id) throw unavailable()
      return { id, cacheKey: voiceKey(account, id, pref.daily) }
    } catch { throw unavailable() }
  }
  return { capture, read, save, resolve, snapshot, subscribe: (fn: () => void) => ctx.workspaces.list.subscribe(fn),
    dedicated: (account: string) => localStorage.getItem(`${key(account)}.dedicated`) }
}
