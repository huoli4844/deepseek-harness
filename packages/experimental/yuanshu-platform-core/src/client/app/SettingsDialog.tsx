/** 工作台设置正文与兼容弹窗；技能、智能体与插件的浏览、安装和上传由元枢市场承担。 */
import { PersonalConfigPanel, type usePersonalConfig } from '../modules/personal-config/index.ts'
import { useCallback, useEffect, useState } from 'react'
import { Button, Modal } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import { AssistantPanelSettings } from './AssistantPanelSettings.tsx'
import type { useAssistantPreferences } from './assistant-preferences.ts'
import { WindowModeSettings } from './WindowModeSettings.tsx'
import css from './SettingsDialog.module.css'

export type WorkbenchTheme = 'dark' | 'light' | 'system' | 'pine' | 'sand' | 'plum'
export type WorkbenchTextSize = 'small' | 'normal' | 'large'

/** 已注册的智能体预设；个人配置同步用它记录本机清单。 */
export interface InstalledAgentEntry {
  readonly id: string
  readonly name?: string
  readonly description?: string
  readonly isDefault: boolean
  readonly broken?: string
}

/** 本机技能目录条目；个人配置同步用它记录已安装技能。 */
export interface InstalledSkillEntry {
  readonly name: string
  readonly modelInvocable: boolean
}

export interface WorkbenchSettingsSource {
  /** 读取当前宿主已经注册的 Agent preset，包括加载失败项。 */
  readonly loadAgents: () => Promise<readonly InstalledAgentEntry[]>
  /** 读取当前会话的技能目录；没有可用会话或接口失败时返回空列表。 */
  readonly loadSkills: (sessionId?: string) => Promise<readonly InstalledSkillEntry[]>
}

/** 设置正文与兼容弹窗共用的配置和动作。 */
export interface SettingsDialogProps {
  /** 原生设置选中分类；设置后直接渲染正文，不创建弹窗或内部导航。 */
  readonly section?: SettingsTab
  readonly personalConfig?: ReturnType<typeof usePersonalConfig>
  readonly assistant?: ReturnType<typeof useAssistantPreferences>
  readonly open: boolean
  readonly onClose: () => void
  readonly t: PropsLocale<'yuanshu.workbench'>['t']
}

/** 原生设置分类与兼容页签的稳定标识。 */
export type SettingsTab = 'mode' | 'personalConfig'
const TAB_ORDER: readonly SettingsTab[] = ['mode', 'personalConfig']

/**
 * Render the workbench settings dialog.
 * @param props - Open state, current values, and change callbacks.
 * @returns the dialog element.
 */
export function SettingsDialog({
  section, open, onClose, t,
  assistant, personalConfig,
}: SettingsDialogProps) {
  const [selectedTab, setTab] = useState<SettingsTab>('mode')
  const tab = section ?? selectedTab
  useEffect(() => { if (open) setTab('mode') }, [open])

  const retryPersonalConfig = useCallback(() => { personalConfig?.retry() }, [personalConfig])

  const content = (
    <div className={section ? css.embedded : css.layout}>
      {!section && <div className={css.tabs} role="tablist" aria-label={t('settings.title')} aria-orientation="vertical">
        {TAB_ORDER.map(value => (
          <button
            key={value}
            type="button"
            role="tab"
            id={`workbench-settings-tab-${value}`}
            aria-controls="workbench-settings-panel"
            aria-selected={tab === value}
            tabIndex={tab === value ? 0 : -1}
            className={tab === value ? css.tabActive : css.tab}
            onClick={() => { setTab(value) }}
            onKeyDown={(event) => {
              const index = TAB_ORDER.indexOf(value)
              const next = event.key === 'ArrowDown' || event.key === 'ArrowRight' ? (index + 1) % TAB_ORDER.length
                : event.key === 'ArrowUp' || event.key === 'ArrowLeft' ? (index + TAB_ORDER.length - 1) % TAB_ORDER.length
                  : event.key === 'Home' ? 0 : event.key === 'End' ? TAB_ORDER.length - 1 : -1
              if (next < 0) return
              event.preventDefault()
              const nextTab = TAB_ORDER[next]
              if (nextTab === undefined) return
              setTab(nextTab)
              document.getElementById(`workbench-settings-tab-${nextTab}`)?.focus()
            }}
          >{value === 'personalConfig' ? '个人配置' : t(`settings.tab.${value}`)}</button>
        ))}
      </div>}
      <div className={css.panel} role={section ? undefined : 'tabpanel'} id={section ? undefined : 'workbench-settings-panel'}
        aria-labelledby={section ? undefined : `workbench-settings-tab-${tab}`}>
        {tab === 'personalConfig' && <PersonalConfigPanel value={personalConfig?.value}
          status={personalConfig?.status ?? { phase: 'loading' }} onRetry={retryPersonalConfig} />}
        {tab === 'mode' && <>
          <WindowModeSettings />
          {assistant && <AssistantPanelSettings {...assistant} t={t} />}
        </>}
      </div>
    </div>
  )
  if (section) return content
  return (
    <Modal
      open={open}
      className={css.dialog ?? ''}
      title={t('settings.title')}
      closeLabel={t('settings.close')}
      footer={<Button className={css.footerButton} onClick={onClose}>{t('settings.close')}</Button>}
      onClose={onClose}
    >
      {content}
    </Modal>
  )
}
