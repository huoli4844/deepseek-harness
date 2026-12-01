/** 智能体设置容器：展示宿主 preset、本机可管理包和后台包，并编排上传下载与卸载。 */
import { useEffect, useState } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { LocalAgentEntry, RemoteAgentEntry } from './agent-store-api.ts'
import css from './AgentSettingsPanel.module.css'

/** 本地 Agent preset 的用户可见信息。 */
export interface InstalledAgentEntry {
  readonly id: string
  readonly name?: string
  readonly description?: string
  readonly isDefault: boolean
  readonly broken?: string
}

/** 智能体设置所需的数据操作。 */
export interface AgentSettingsSource {
  readonly loadAgents: () => Promise<readonly InstalledAgentEntry[]>
  readonly loadLocalAgentPackages?: () => Promise<readonly LocalAgentEntry[]>
  readonly loadRemoteAgents?: () => Promise<readonly RemoteAgentEntry[]>
  readonly downloadRemoteAgent?: (code: string, version: string) => Promise<void>
  readonly uploadLocalAgent?: (code: string) => Promise<void>
  readonly uploadPresetAgent?: (id: string) => Promise<void>
  readonly uninstallLocalAgent?: (code: string) => Promise<void>
}

/** 设置页的本机与后台智能体清单。 */
export function AgentSettingsPanel({ source, t }: {
  readonly source: AgentSettingsSource | undefined
  readonly t: PropsLocale<'yuanshu.workbench'>['t']
}) {
  const [presets, setPresets] = useState<readonly InstalledAgentEntry[]>()
  const [presetsError, setPresetsError] = useState(false)
  const [local, setLocal] = useState<readonly LocalAgentEntry[]>()
  const [remote, setRemote] = useState<readonly RemoteAgentEntry[]>()
  const [remoteError, setRemoteError] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<string>()

  useEffect(() => {
    if (source === undefined) return
    let active = true
    void source.loadAgents().then(
      (rows) => { if (active) setPresets(rows) },
      (error: unknown) => { console.error('[yuanshu-workbench] 读取宿主智能体失败', error); if (active) setPresetsError(true) },
    )
    void (source.loadLocalAgentPackages?.() ?? Promise.resolve([])).then(
      (rows) => { if (active) setLocal(rows) },
      (error: unknown) => { console.error('[yuanshu-workbench] 读取本机智能体包失败', error) },
    )
    void (source.loadRemoteAgents?.() ?? Promise.resolve([])).then(
      (rows) => { if (active) setRemote(rows) },
      (error: unknown) => {
        console.error('[yuanshu-workbench] 读取后台智能体失败', error)
        if (active) setRemoteError(error instanceof Error ? error.message : t('settings.agentRemoteFailed'))
      },
    )
    return () => { active = false }
  }, [source])

  const act = async (run: () => Promise<void>, refresh?: () => Promise<void>): Promise<void> => {
    setBusy(true)
    setNotice(undefined)
    try {
      await run()
      if (refresh !== undefined) await refresh()
      setNotice(t('settings.agentActionDone'))
    } catch (error) {
      setNotice(error instanceof Error ? error.message : t('settings.agentActionFailed'))
    } finally { setBusy(false) }
  }

  return <section className={css.section}>
    <h3 className={css.title}>{t('settings.agents')}</h3>
    <p className={css.hint}>{t('settings.agentsHint')}</p>
    {source === undefined ? <p className={css.hint}>{t('settings.unavailable')}</p> : <>
      <h4 className={css.title}>{t('settings.agentPresets')}</h4>
      {presetsError ? <p className={css.hint}>{t('settings.agentsFailed')}</p>
        : presets === undefined ? <p className={css.hint}>{t('settings.loading')}</p>
          : <>
            {presets.length === 0 ? <p className={css.hint}>{t('settings.agentsEmpty')}</p> : <ul className={css.list}>
              {presets.map(agent => <li key={agent.id} className={css.card}>
                <div className={css.cardTop}>
                  <strong className={css.name} title={agent.name?.trim() || agent.id}>{agent.name?.trim() || agent.id}</strong>
                  <Button size="sm" variant="ghost" disabled={busy || agent.broken !== undefined || source.uploadPresetAgent === undefined}
                    onClick={() => {
                      const upload = source.uploadPresetAgent
                      if (upload === undefined) return
                      void act(() => upload(agent.id), async () => {
                        setRemote(await (source.loadRemoteAgents?.() ?? Promise.resolve([])))
                      })
                    }}>{t('settings.agentUpload')}</Button>
                </div>
                <div className={css.badges}>
                  {agent.isDefault ? <span className={css.badge}>{t('settings.agentDefault')}</span> : null}
                  <span className={agent.broken === undefined ? css.badge : css.broken}>
                    {t(agent.broken === undefined ? 'settings.agentReady' : 'settings.agentUnavailable')}
                  </span>
                </div>
                <p className={css.description}>{agent.description || t('settings.agentNoDescription')}</p>
                <code className={css.id}>{agent.id}</code>
                <p className={css.hint}>{t('settings.agentPresetManagedByHost')}</p>
              </li>)}</ul>}
          </>}
      {local !== undefined && local.length > 0 ? <>
        <h4 className={css.title}>{t('settings.agentLocalPackages')}</h4>
        <ul className={css.list}>
          {local.map(agent => <li key={agent.code} className={css.card}>
            <div className={css.cardTop}>
              <strong className={css.name} title={agent.name}>{agent.name}</strong>
              <Button size="sm" variant="ghost" disabled={busy || source.uploadLocalAgent === undefined} onClick={() => {
                const upload = source.uploadLocalAgent
                if (upload === undefined) return
                void act(() => upload(agent.code), async () => {
                  setRemote(await (source.loadRemoteAgents?.() ?? Promise.resolve([])))
                })
              }}>{t('settings.agentUpload')}</Button>
            </div>
            <div className={css.badges}><span className={css.badge}>{agent.version}</span></div>
            <p className={css.description}>{agent.description}</p><code className={css.id}>{agent.code}</code>
            <div className={css.actions}>
              <Button size="sm" variant="ghost" disabled={busy || source.uninstallLocalAgent === undefined} onClick={() => {
                const uninstall = source.uninstallLocalAgent
                if (uninstall === undefined) return
                if (window.confirm(t('settings.agentUninstallConfirm', { name: agent.name }))) {
                  void act(() => uninstall(agent.code), async () => {
                    setLocal(await (source.loadLocalAgentPackages?.() ?? Promise.resolve([])))
                  })
                }
              }}>{t('settings.agentUninstall')}</Button>
            </div>
          </li>)}</ul>
      </> : null}
      <h4 className={css.title}>{t('settings.agentRemote')}</h4>
      {remoteError !== undefined ? <p className={css.hint}>{remoteError}</p>
        : remote === undefined ? <p className={css.hint}>{t('settings.loading')}</p>
          : remote.length === 0 ? <p className={css.hint}>{t('settings.agentRemoteEmpty')}</p> : <ul className={css.list}>
            {remote.map(agent => <li key={agent.code} className={css.card}>
              <div className={css.cardHead}><strong className={css.name} title={agent.name}>{agent.name}</strong>
                {agent.latestVersion === undefined ? null : <span className={css.badge}>{agent.latestVersion}</span>}</div>
              <p className={css.description}>{agent.description}</p><code className={css.id}>{agent.code}</code>
              {agent.latestVersion === undefined ? null : <div className={css.actions}><Button size="sm" variant="outline"
                disabled={busy || source.downloadRemoteAgent === undefined}
                onClick={() => {
                  const download = source.downloadRemoteAgent
                  if (download !== undefined) void act(() => download(agent.code, agent.latestVersion ?? ''))
                }}>
                {t('settings.agentDownload')}</Button></div>}
            </li>)}</ul>}
      {notice === undefined ? null : <p className={css.hint}>{notice}</p>}
    </>}
  </section>
}
