/** 原生设置接入：注册平级设置分类和唯一配置容器，不修改 Harness 自身设置实现。 */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-ui-settings/client'
import { useEffect, useSyncExternalStore } from 'react'
import { SettingsDialog, type SettingsTab, type WorkbenchSettingsSource, type SettingsDialogProps } from './SettingsDialog.tsx'
import { createSettingsRuntime, type SettingsRuntime } from './settings/runtime.ts'
import { DataSyncSettings } from './settings/DataSyncSettings.tsx'
import { LogSettings } from './settings/LogSettings.tsx'
import { useWorkbenchPreferences } from './settings/use-workbench-preferences.ts'

const closeSection = () => {}

const sections: readonly { readonly tab: SettingsTab; readonly label: string }[] = [
  { tab: 'mode', label: '工作模式' },
  { tab: 'personalConfig', label: '个人配置' },
]

function SettingsOwner({ runtime, source }: { readonly runtime: SettingsRuntime; readonly source: WorkbenchSettingsSource }) {
  const sessionId = useSyncExternalStore(runtime.session.subscribe, runtime.session.getSnapshot)
  const preferences = useWorkbenchPreferences(source, sessionId)
  useEffect(() => { runtime.preferences.set(preferences) }, [runtime, preferences])
  useEffect(() => () => { runtime.preferences.set(undefined) }, [runtime])
  return null
}

/** 将元枢设置接入 Harness 原生设置，所有租户保留个人配置入口。 */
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
  ctx.slots.inject('settings.section', () => ctx.slots.register({
    name: 'settings.section', id: 'yuanshu-logs', label: '日志信息', order: 111,
  }, LogSettings))
  return runtime
}

function NativeSettingsSection({ runtime, tab, t }: {
  readonly runtime: SettingsRuntime
  readonly tab: SettingsTab
  readonly t: SettingsDialogProps['t']
}) {
  const value = useSyncExternalStore(runtime.preferences.subscribe, runtime.preferences.getSnapshot)
  if (!value) return <p role="status">正在加载个人设置…</p>
  const { assistant, personalConfig } = value
  return <SettingsDialog section={tab} open onClose={closeSection} t={t}
    assistant={{ ...assistant, update: personalConfig.assistant }}
    personalConfig={personalConfig} />
}
