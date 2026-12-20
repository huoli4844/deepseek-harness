/** 数字人总开关控制形象浮层和设置内容，不管理录音或播放资源。 */
import { useEffect } from 'react'
import type { HostObservable, InjectFace } from '@deepseek-ai/dsh-client-ui-slots/client'
import { currentWindowMode, switchWindowMode, useLocaleText, type AssistantService } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { AvatarSettingsSection } from './AvatarSettingsSection.tsx'
import { AvatarOverlay } from './VrmAvatar.tsx'
import css from './avatar-settings.module.css'

type HostProps = InjectFace<{ assistant: AssistantService; hooks: { enabled: HostObservable<boolean> } }>

/** 关闭时卸载数字人，并从已打开的小窗返回工作台。
 * @param props - 插槽提供的助理与开关状态。
 * @returns 已启用的数字人浮层，或空内容。
 */
export function AvatarHost({ assistant, useEnabled }: HostProps) {
  const enabled = useEnabled(value => value)
  useEffect(() => {
    if (enabled || currentWindowMode() !== 'pet') return
    void switchWindowMode('workbench').catch((error: unknown) => {
      console.warn('数字人已关闭，未能返回工作台', error)
    })
  }, [enabled])
  return enabled ? <AvatarOverlay assistant={assistant} /> : null
}

/** 设置页始终显示总开关；开启后才加载形象与语音设置。
 * @param props - 插槽提供的助理、开关状态与保存操作。
 * @returns 数字人设置分区。
 */
export function AvatarSettingsHost({ assistant, useEnabled, setEnabled }: HostProps & { setEnabled: (value: boolean) => void }) {
  const t = useLocaleText()
  const enabled = useEnabled(value => value)
  return <div className={css.section}>
    <div>
      <label className={css.option}>
        <input type="checkbox" checked={enabled} onChange={(event) => { setEnabled(event.currentTarget.checked) }} />
        {t('host.enable')}
      </label>
      <p className={css.hint}>{t('host.enableHint')}</p>
    </div>
    {enabled && <AvatarSettingsSection assistant={assistant} reminders={assistant.reminders} wakePhrase={assistant.wakePhrase} />}
  </div>
}
