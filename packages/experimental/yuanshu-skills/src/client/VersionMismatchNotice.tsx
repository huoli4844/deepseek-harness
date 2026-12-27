/** 市场卡片中的版本不一致提醒：展示本地与后台版本并提供上传或下载操作。 */
import type { MouseEventHandler } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import css from './skills.module.css'

/** 版本不一致提醒条。 */
export function VersionMismatchNotice({ title, localLabel, localVersion, remoteLabel, remoteVersion,
  actionLabel, onAction, actionData, disabled }: {
  readonly title: string
  readonly localLabel: string
  readonly localVersion: string
  readonly remoteLabel: string
  readonly remoteVersion: string
  readonly actionLabel: string
  readonly onAction: MouseEventHandler<HTMLButtonElement>
  readonly actionData?: { readonly action: string; readonly id: string } | undefined
  readonly disabled?: boolean | undefined
}) {
  return <div className={css.versionMismatch} role="note">
    <div className={css.versionMismatchHead}>
      <span className={css.versionMismatchTitle}>
        <span className={css.versionMismatchDot} aria-hidden="true" />
        {title}
      </span>
      <Button size="sm" variant="outline" className={css.versionMismatchAction} disabled={disabled}
        {...(actionData === undefined ? {} : { 'data-action': actionData.action, 'data-id': actionData.id })}
        onClick={onAction}>{actionLabel}</Button>
    </div>
    <div className={css.versionMismatchVersions}>
      <span>{localLabel} <strong>{localVersion}</strong></span>
      <span>{remoteLabel} <strong>{remoteVersion}</strong></span>
    </div>
  </div>
}
