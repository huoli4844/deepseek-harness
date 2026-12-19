/** Settings row for checking Desktop updates and reading release notes. */
import { useCallback, useState } from 'react'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { DesktopUpdatePresentation } from '../types.ts'
import type { DesktopUpdateSource } from './desktop-update-source.ts'
import { BUSY_UPDATE_PHASES, updateCopy } from './desktop-update-copy.ts'
import css from './DesktopUpdateCheckRow.module.css'

/** Shell update observation and explicit user actions injected into the check row. */
export interface DesktopUpdateCheckRowInjected {
  hooks: { desktopUpdate: DesktopUpdateSource['store'] }
  check: () => Promise<DesktopUpdatePresentation | undefined>
  open: () => void
}

/** Props for the Desktop-only update check settings row. */
export type DesktopUpdateCheckRowProps =
  PropsRuntime<'settings.general.group.updates.item'> &
  PropsLocale<'settings'> &
  InjectFace<DesktopUpdateCheckRowInjected>

function statusText(state: DesktopUpdatePresentation | undefined, failed: boolean, t: PropsLocale<'settings'>['t']): string | undefined {
  if (failed && state?.phase !== 'error') return t('desktop.update.checkFailed')
  if (state === undefined) return undefined
  if (state.configurationError !== undefined) return updateCopy(state, t).detail
  if (state.phase === 'checking') return t('desktop.update.checking')
  if (state.phase === 'available') {
    return t('desktop.updateAvailableVersion', { version: state.version ?? state.latestVersion ?? '' })
  }
  if (state.phase === 'idle') {
    return state.latestVersion === undefined ? undefined : t('desktop.updateUpToDate')
  }
  return updateCopy(state, t).detail
}

function failureStatus(state: DesktopUpdatePresentation | undefined, failed: boolean): boolean {
  return failed || state?.phase === 'error' || state?.configurationError !== undefined
}

function actionLabel(state: DesktopUpdatePresentation | undefined, t: PropsLocale<'settings'>['t']): string | undefined {
  if (state === undefined || state.configurationError !== undefined) return undefined
  if (state.phase === 'available') return t('desktop.updateDownloadInstall')
  if (state.phase === 'ready') return t('desktop.update.ready')
  if (state.phase === 'error' && (state.failure === 'download' || state.failure?.startsWith('download-') === true)) {
    return t('desktop.update.retry')
  }
  return undefined
}

/**
 * Render the update check button, current update status, and release description.
 * @param props - Shared update observation, actions, and localized copy.
 * @returns The Desktop-only settings row.
 */
export function DesktopUpdateCheckRow({ t, useDesktopUpdate, check, open }: DesktopUpdateCheckRowProps) {
  const snapshot = useDesktopUpdate(value => value)
  const [checking, setChecking] = useState(false)
  const state = snapshot.presentation
  const busyCheck = checking || state?.phase === 'checking'
  const busyAction = snapshot.opening || (state !== undefined && BUSY_UPDATE_PHASES.has(state.phase))
  const error = failureStatus(state, snapshot.failed)
  const status = statusText(state, snapshot.failed, t)
  const action = actionLabel(state, t)
  const notes = state?.releaseNotes?.trim()
  const notesVersion = state?.latestVersion ?? state?.version
  const currentVersion = state?.currentVersion ?? process.env.DSH_CLIENT_VERSION
  const runCheck = useCallback((): void => {
    if (busyCheck) return
    setChecking(true)
    void check().catch((_checkFailure: unknown) => {
      // DesktopUpdateSource records the failure in the shared view for display.
    }).finally(() => { setChecking(false) })
  }, [busyCheck, check])
  const runAction = useCallback((): void => {
    if (busyAction || state?.configurationError !== undefined) return
    open()
  }, [busyAction, open, state?.configurationError])
  return <div className={css.row} role="group" aria-label={t('desktop.updateCheck')}>
    <div className={css.header}>
      <div className={css.title}>{t('desktop.updateCheckDescription')}</div>
      <div className={css.actions}>
        <button type="button" className={css.action} disabled={busyCheck} aria-busy={busyCheck} onClick={runCheck}>
          {busyCheck ? t('desktop.update.checking') : t('desktop.updateCheck')}
        </button>
        {action !== undefined && (
          <button type="button" className={css.action} disabled={busyAction} aria-busy={busyAction} onClick={runAction}>
            {action}
          </button>
        )}
      </div>
    </div>
    {currentVersion !== undefined && currentVersion !== '' && (
      <div className={css.currentVersion}>{t('general.currentVersion', { version: currentVersion })}</div>
    )}
    {status !== undefined && (
      <div role={error ? 'alert' : 'status'} className={error ? css.statusError : css.status}>{status}</div>
    )}
    {notes !== undefined && notes !== '' && (
      <section className={css.releaseNotes} aria-label={t('desktop.updateReleaseNotes')}>
        <div className={css.releaseTitle}>
          {t('desktop.updateReleaseNotes')}{notesVersion === undefined ? '' : ` · ${notesVersion}`}
        </div>
        <div className={css.releaseBody}>{notes}</div>
      </section>
    )}
  </div>
}
