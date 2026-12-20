/** 原生设置接入：注册平级设置分类和唯一配置容器，不修改 Harness 自身设置实现。 */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-ui-settings/client'
import { useEffect, useSyncExternalStore } from 'react'
import { SettingsDialog, type SettingsTab, type WorkbenchSettingsSource, type SettingsDialogProps } from './SettingsDialog.tsx'
import { createSettingsRuntime, type SettingsRuntime } from './settings/runtime.ts'
import { DataSyncSettings } from './settings/DataSyncSettings.tsx'
import { useWorkbenchPreferences } from './settings/use-workbench-preferences.ts'

const closeSection = () => {}

const sections: readonly { readonly tab: SettingsTab; readonly labelKey: 'settings.section.mode' | 'settings.tab.personalConfig' }[] = [
  { tab: 'mode', labelKey: 'settings.section.mode' },
  { tab: 'personalConfig', labelKey: 'settings.tab.personalConfig' },
]

function SettingsOwner({ runtime, source, t }: {
  readonly runtime: SettingsRuntime
  readonly source: WorkbenchSettingsSource
  readonly t: SettingsDialogProps['t']
}) {
  const sessionId = useSyncExternalStore(runtime.session.subscribe, runtime.session.getSnapshot)
  const preferences = useWorkbenchPreferences(source, sessionId, t)
  useEffect(() => { runtime.preferences.set(preferences) }, [runtime, preferences])
  useEffect(() => () => { runtime.preferences.set(undefined) }, [runtime])
  return null
}

/** 将元枢设置接入 Harness 原生设置，所有租户保留个人配置入口。 */
export function registerWorkbenchSettings(ctx: Context, source: WorkbenchSettingsSource): SettingsRuntime {
  const runtime = createSettingsRuntime()
  ctx.slots.inject('shell.overlay', () => ctx.slots.register({
    name: 'shell.overlay', id: 'yuanshu-settings-owner', locale: 'yuanshu.workbench',
    inject: () => ({ runtime, source }),
  }, SettingsOwner))
  const t = ctx.locale.bind('yuanshu.workbench')
  for (const [index, { tab, labelKey }] of sections.entries()) {
    ctx.slots.inject('settings.section', () => ctx.slots.register({
      name: 'settings.section', id: `yuanshu-${tab}`, label: () => t(labelKey), order: 100 + index,
      locale: 'yuanshu.workbench', inject: () => ({ runtime, tab }),
    }, NativeSettingsSection))
  }
  ctx.slots.inject('settings.section', () => ctx.slots.register({
    name: 'settings.section', id: 'yuanshu-data-sync', label: () => t('sync.title'), order: 110,
    locale: 'yuanshu.workbench',
  }, DataSyncSettings))
  return runtime
}

function NativeSettingsSection({ runtime, tab, t }: {
  readonly runtime: SettingsRuntime
  readonly tab: SettingsTab
  readonly t: SettingsDialogProps['t']
}) {
  const value = useSyncExternalStore(runtime.preferences.subscribe, runtime.preferences.getSnapshot)
  if (!value) return <p role="status">{t('settings.loadingPersonal')}</p>
  const { assistant, personalConfig } = value
  return <SettingsDialog section={tab} open onClose={closeSection} t={t}
    assistant={{ ...assistant, update: personalConfig.assistant }}
    personalConfig={personalConfig} />
}
