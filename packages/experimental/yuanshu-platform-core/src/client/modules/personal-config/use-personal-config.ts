/** 个人配置容器：登录恢复、监听个人页和外观修改、编排自动同步，不直接访问云端 API 或安装文件。 */
import { useEffect, useRef, useState } from 'react'
import type { WorkbenchSettingsSource, WorkbenchTheme, WorkbenchTextSize } from '../../app/SettingsDialog.tsx'
import type { AssistantPreferences } from '../../app/assistant-preferences.ts'
import { resolveWorkbenchTranslate, type WorkbenchTranslate } from '../../shared/workbench-text.ts'
import { assistantAccountKey, createCredentialGuard } from '../business-forms/index.ts'
import { personalPagesChanged, readPersonalPages, writePages } from '../personal-pages/index.ts'
import { configurationSource, fetchLogDirectory } from './source.ts'
import { ConfigurationSync } from './sync.ts'
import type { ConfigurationStatus, PersonalConfiguration } from './model.ts'
import {
  readSidebarDisplay, sidebarDisplayEqual, SIDEBAR_DISPLAY_EVENT, SIDEBAR_DISPLAY_KEY, writeSidebarDisplay,
} from './sidebar-preferences.ts'
interface Inputs {
  readonly theme: WorkbenchTheme
  readonly textSize: WorkbenchTextSize
  readonly assistant: AssistantPreferences
  readonly onTheme: (value: WorkbenchTheme) => void
  readonly onTextSize: (value: WorkbenchTextSize) => void
  readonly onAssistant: (value: AssistantPreferences) => void
  readonly source?: WorkbenchSettingsSource | undefined
  readonly sessionId?: string | undefined
  readonly t?: WorkbenchTranslate | undefined
}
/** 每个工作台实例绑定当前员工；源数据变更后自动排队保存，失败可在设置页重试。 */
export function usePersonalConfig(input: Inputs) {
  const current = useRef(input); current.current = input
  const engine = useRef<ConfigurationSync | undefined>(undefined)
  const config = useRef<PersonalConfiguration | undefined>(undefined)
  const early = useRef<Partial<Pick<PersonalConfiguration, 'appearance' | 'assistant'>>>({})
  const [value, setValue] = useState<PersonalConfiguration>()
  const [status, setStatus] = useState<ConfigurationStatus>({ phase: 'loading' })
  const [reload, setReload] = useState(0)
  const snapshot = () => config.current
  const patch = (change: Partial<PersonalConfiguration>) => {
    if (!config.current) { early.current = { ...early.current, ...change }; return }
    engine.current?.update({ ...config.current, ...change })
  }
  const refreshPackages = async () => {
    const source = current.current.source
    if (!source || !config.current) return
    const active = engine.current
    const [skills, agents] = await Promise.all([current.current.sessionId ? source.loadSkills(current.current.sessionId) : undefined,
      source.loadAgents()])
    if (!snapshot() || active !== engine.current) return
    // 首次同步写入本机清单；已有清单时保留云端记录，避免覆盖其他设备的已安装项。
    patch({ ...(skills && !config.current.skills.length
      ? { skills: skills.map(({ name, modelInvocable }) => ({ name, modelInvocable })) } : {}),
    ...(!config.current.agents.length ? { agents: agents.map(({ id, name, isDefault }) => ({ id, name, isDefault })) } : {}) })
  }
  useEffect(() => {
    const lifetime = new AbortController()
    const sameAccount = createCredentialGuard()
    const t = resolveWorkbenchTranslate(current.current.t)
    let applying = false, account: string | undefined
    const edits = { pages: false, sidebar: false }
    let runtime: ConfigurationSync | undefined
    config.current = undefined
    setValue(undefined); setStatus({ phase: 'loading' })
    const changed = () => {
      if (applying) return
      edits.pages = true
      if (account && config.current) void readPersonalPages(account).then((pages) => {
        if (!lifetime.signal.aborted && config.current) runtime?.update({ ...config.current, personalPages: pages })
      }).catch(() => { if (!lifetime.signal.aborted) setStatus({ phase: 'error', message: t('personalConfig.pagesReadFailed') }) })
    }
    const sidebarChanged = () => {
      if (applying) return
      edits.sidebar = true
      patch({ sidebar: readSidebarDisplay() })
    }
    const sidebarStorageChanged = (event: StorageEvent) => {
      if (event.key === null || event.key === SIDEBAR_DISPLAY_KEY) sidebarChanged()
    }
    personalPagesChanged.addEventListener('change', changed)
    window.addEventListener(SIDEBAR_DISPLAY_EVENT, sidebarChanged)
    window.addEventListener('storage', sidebarStorageChanged)
    void (async () => {
      account = await assistantAccountKey(lifetime.signal)
      const source = configurationSource(account, lifetime.signal, t)
      const localPages = await readPersonalPages(account)
      const logDirectory = await fetchLogDirectory(lifetime.signal).catch(() => undefined)
      lifetime.signal.throwIfAborted()
      runtime = new ConfigurationSync(source, (next, state) => {
        if (lifetime.signal.aborted) return
        config.current = next; setValue(next); setStatus(state)
      }, t)
      engine.current = runtime
      const local: PersonalConfiguration = { schemaVersion: 1,
        ...(logDirectory === undefined ? {} : { logging: { directory: logDirectory } }),
        appearance: { theme: current.current.theme, textSize: current.current.textSize },
        assistant: current.current.assistant, sidebar: readSidebarDisplay(), personalPages: localPages, skills: [], agents: [] }
      const restored = await runtime.start(local)
      const mergedBase = { ...restored,
        ...(logDirectory === undefined ? {} : { logging: { directory: logDirectory } }),
        ...early.current,
        ...(edits.pages ? { personalPages: await readPersonalPages(account) } : {}) }
      const localSidebar = readSidebarDisplay()
      const mergedSidebar = edits.sidebar ? localSidebar : mergedBase.sidebar ?? localSidebar
      const merged: PersonalConfiguration = { ...mergedBase, sidebar: mergedSidebar }
      lifetime.signal.throwIfAborted()
      if (!source.same()) throw new Error(t('personalConfig.identityChanged'))
      applying = true
      await writePages(account, merged.personalPages)
      lifetime.signal.throwIfAborted()
      if (!source.same()) throw new Error(t('personalConfig.identityChanged'))
      if (!sidebarDisplayEqual(readSidebarDisplay(), mergedSidebar)) writeSidebarDisplay(mergedSidebar)
      current.current.onTheme(merged.appearance.theme); current.current.onTextSize(merged.appearance.textSize)
      current.current.onAssistant(merged.assistant)
      early.current = {}; applying = false
      runtime.update(merged)
      await refreshPackages().catch(() => undefined)
      await runtime.flush()
    })().catch((error: unknown) => {
      if (!lifetime.signal.aborted) setStatus({ phase: 'error', message: error instanceof Error ? error.message : t('personalConfig.loadFailed') })
    })
    const online = () => { void runtime?.flush() }
    const identityChanged = (event: StorageEvent) => {
      if ((event.key === 'workbench-client-token' || event.key === 'yuanshu-active-tenant' || event.key === null) && !sameAccount()) {
        lifetime.abort(); runtime?.stop(); config.current = undefined; setValue(undefined)
        setStatus({ phase: 'error', message: t('personalConfig.identityChangedReload') })
      }
    }
    window.addEventListener('online', online); window.addEventListener('storage', identityChanged)
    return () => {
      lifetime.abort(); runtime?.stop(); engine.current = undefined
      personalPagesChanged.removeEventListener('change', changed)
      window.removeEventListener(SIDEBAR_DISPLAY_EVENT, sidebarChanged)
      window.removeEventListener('storage', sidebarStorageChanged)
      window.removeEventListener('online', online); window.removeEventListener('storage', identityChanged)
    }
  }, [reload])
  useEffect(() => { void refreshPackages().catch(() => undefined) }, [input.sessionId])
  return { value, status,
    retry: () => {
      if (config.current) void engine.current?.flush()
      else setReload(count => count + 1)
    },
    theme: (theme: WorkbenchTheme) => {
      input.onTheme(theme); patch({ appearance: { theme, textSize: config.current?.appearance.textSize ?? current.current.textSize } })
    },
    textSize: (textSize: WorkbenchTextSize) => {
      input.onTextSize(textSize); patch({ appearance: { theme: config.current?.appearance.theme ?? current.current.theme, textSize } })
    },
    assistant: (assistant: AssistantPreferences) => { input.onAssistant(assistant); patch({ assistant }) },
  }
}
