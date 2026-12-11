/** 原生设置接入：注册平级设置分类和唯一配置容器，不修改 Harness 自身设置实现。 */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-ui-settings/client'
import { useEffect, useSyncExternalStore } from 'react'
import { SettingsDialog, type SettingsTab, type WorkbenchSettingsSource, type SettingsDialogProps } from './SettingsDialog.tsx'
import { createSettingsRuntime, type SettingsRuntime } from './settings/runtime.ts'
import { DataSyncSettings } from './settings/DataSyncSettings.tsx'
import { useWorkbenchPreferences } from './settings/use-workbench-preferences.ts'

const closeSection = () => {}

const sections: readonly { readonly tab: SettingsTab; readonly label: string }[] = [
  { tab: 'appearance', label: '岗位工作台外观' },
  { tab: 'mode', label: '工作模式' },
  { tab: 'business', label: '业务设置' },
  { tab: 'plugins', label: '元枢插件' },
  { tab: 'agents', label: '元枢本机智能体' },
  { tab: 'skills', label: '元枢本机技能' },
  { tab: 'skillPackages', label: '元枢平台技能包' },
  { tab: 'platformAgents', label: '元枢平台智能体' },
  { tab: 'personalPages', label: '个人页管理' },
  { tab: 'personalConfig', label: '个人配置' },
]

function SettingsOwner({ runtime, source }: { readonly runtime: SettingsRuntime; readonly source: WorkbenchSettingsSource }) {
  const sessionId = useSyncExternalStore(runtime.session.subscribe, runtime.session.getSnapshot)
  const preferences = useWorkbenchPreferences(source, sessionId)
  useEffect(() => { runtime.preferences.set(preferences) }, [runtime, preferences])
  useEffect(() => () => { runtime.preferences.set(undefined) }, [runtime])
  return null
}

/** 将岗位设置正文注册到 Harness 原生设置；容器生命周期由 shell.overlay 管理。 */
export function registerWorkbenchSettings(ctx: Context, source: WorkbenchSettingsSource): SettingsRuntime {
  const runtime = createSettingsRuntime()
  ctx.slots.inject('shell.overlay', () => ctx.slots.register({
    name: 'shell.overlay', id: 'yuanshu-settings-owner', inject: () => ({ runtime, source }),
  }, SettingsOwner))
  const t = ctx.locale.bind('yuanshu.workbench')
  for (const { tab, label } of sections) {
    ctx.slots.inject('settings.section', () => ctx.slots.register({
      name: 'settings.section', id: `yuanshu-${tab}`, label, order: 100 + sections.findIndex(item => item.tab === tab),
      inject: () => ({ runtime, tab, t }),
    }, NativeSettingsSection))
  }
  ctx.slots.inject('settings.section', () => ctx.slots.register({
    name: 'settings.section', id: 'yuanshu-data-sync', label: '数据同步', order: 110,
    inject: () => ({ t }),
  }, DataSyncSettings))
  return runtime
}

function NativeSettingsSection({ runtime, tab, t }: {
  readonly runtime: SettingsRuntime
  readonly tab: SettingsTab
  readonly t: SettingsDialogProps['t']
}) {
  const value = useSyncExternalStore(runtime.preferences.subscribe, runtime.preferences.getSnapshot)
  const sessionId = useSyncExternalStore(runtime.session.subscribe, runtime.session.getSnapshot)
  if (!value) return <p role="status">正在加载个人设置…</p>
  const { theme, textSize, resolvedTheme, assistant, desktopPet, menuPermissions, personalConfig } = value
  return <SettingsDialog section={tab} open onClose={closeSection} t={t}
    theme={theme} textSize={textSize} resolvedTheme={resolvedTheme} onTheme={personalConfig.theme}
    onTextSize={personalConfig.textSize} assistant={{ ...assistant, update: personalConfig.assistant }}
    desktopPet={desktopPet} menuPermissions={menuPermissions} personalConfig={personalConfig}
    source={personalConfig.settings} sessionId={sessionId} />
}
