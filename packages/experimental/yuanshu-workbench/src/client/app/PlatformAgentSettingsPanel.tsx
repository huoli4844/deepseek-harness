/** 平台智能体设置容器：通过注入数据源加载后台包并下载，不接触凭据或本机管理。 */
import { useEffect, useState } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { AgentSettingsSource } from './AgentSettingsPanel.tsx'
import type { RemoteAgentEntry } from './agent-store-api.ts'
import css from './AgentSettingsPanel.module.css'

/** 独立展示平台智能体目录及下载状态；每次进入页签重新读取列表。 */
export function PlatformAgentSettingsPanel({ source, t }: {
  readonly source: Pick<AgentSettingsSource, 'loadRemoteAgents' | 'downloadRemoteAgent'> | undefined
  readonly t: PropsLocale<'yuanshu.workbench'>['t']
}) {
  const [rows, setRows] = useState<readonly RemoteAgentEntry[]>()
  const [error, setError] = useState(false)
  const [busy, setBusy] = useState(false)
  const [selected, setSelected] = useState<Readonly<Record<string, string>>>({})
  const [notice, setNotice] = useState<string>()
  const load = source?.loadRemoteAgents

  useEffect(() => {
    if (load === undefined) return
    let active = true
    setRows(undefined)
    setError(false)
    void load().then(
      (data) => { if (active) setRows(data) },
      (reason: unknown) => {
        console.error('[yuanshu-workbench] 读取后台智能体失败', reason)
        if (active) setError(true)
      },
    )
    return () => { active = false }
  }, [load])

  const download = async (code: string, version: string): Promise<void> => {
    if (source?.downloadRemoteAgent === undefined) return
    setBusy(true)
    setNotice(undefined)
    try {
      await source.downloadRemoteAgent(code, version)
      setNotice(t('settings.agentActionDone'))
    } catch (reason) {
      console.error('[yuanshu-workbench] 下载后台智能体失败', reason)
      setNotice(t('settings.agentActionFailed'))
    } finally { setBusy(false) }
  }

  return <section className={css.section}>
    {load === undefined ? <p className={css.hint}>{t('settings.unavailable')}</p>
      : error ? <p className={css.hint} role="alert">{t('settings.agentRemoteFailed')}</p>
        : rows === undefined ? <p className={css.hint}>{t('settings.loading')}</p>
          : <PlatformAgentList rows={rows} busy={busy} canDownload={source?.downloadRemoteAgent !== undefined}
            selected={selected} onSelect={(code, version) => { setSelected(current => ({ ...current, [code]: version })) }}
            onDownload={(code, version) => { void download(code, version) }} t={t} />}
    {notice === undefined ? null : <p className={css.hint} role="status">{notice}</p>}
  </section>
}

/** 平台包列表仅消费摘要和下载回调，沿用本机智能体卡片风格。 */
function PlatformAgentList({ rows, busy, canDownload, onDownload, selected, onSelect, t }: {
  readonly selected: Readonly<Record<string, string>>
  readonly onSelect: (code: string, version: string) => void
  readonly rows: readonly RemoteAgentEntry[]
  readonly busy: boolean
  readonly canDownload: boolean
  readonly onDownload: (code: string, version: string) => void
  readonly t: PropsLocale<'yuanshu.workbench'>['t']
}) {
  if (rows.length === 0) return <p className={css.hint}>{t('settings.agentRemoteEmpty')}</p>
  return <ul className={css.list}>
    {rows.map((agent) => {
      const versions = agent.latestVersion ? [agent.latestVersion] : agent.versions ?? []
      const version = selected[agent.code] ?? versions[0]
      return <li key={agent.code} className={css.card}>
        <div className={css.cardHead}>
          <strong className={css.name} title={agent.name}>{agent.name}</strong>
          {version === undefined ? null : <span className={css.badge}>{version}</span>}
        </div>
        <p className={css.description}>{agent.description || t('settings.agentNoDescription')}</p>
        <code className={css.id}>{agent.code}</code>
        <div className={css.actions}>
          {versions.length > 1 ? <select aria-label={t('settings.agentVersion')} value={version} disabled={busy}
            onChange={(event) => { onSelect(agent.code, event.target.value) }}>
            {versions.map(value => <option key={value} value={value}>{value}</option>)}
          </select> : null}
          <Button size="sm" variant="outline" disabled={busy || !canDownload || version === undefined}
            onClick={() => { if (version !== undefined) onDownload(agent.code, version) }}>
            {t(busy ? 'settings.agentDownloading' : 'settings.agentDownload')}
          </Button>
        </div>
        {version === undefined ? <p className={css.hint}>{t('settings.agentNoPackage')}</p> : null}
      </li>})}
  </ul>
}
