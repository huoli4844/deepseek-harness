import { expect, it } from 'vitest'
import { desktopUpdateErrorSummary, presentDesktopUpdate } from '../src/update-presentation.ts'
import { en, zh } from '../src/locale.ts'
import type { DesktopUpdateState, DshDesktopProductApi } from '../src/ipc.ts'
import type { DesktopUpdateBridge } from '@deepseek-ai/dsh-client-ui-settings-general/types'

it('keeps the Electron preload assignable to the product consumer', () => {
  const assign = (bridge: DshDesktopProductApi['updates']): DesktopUpdateBridge => bridge
  expect(assign).toBeTypeOf('function')
})

it('records visible ordinary-update states without authorizing downloads or installation', async () => {
  const phases: DesktopUpdateState['phase'][] = ['idle', 'available', 'downloading', 'verifying', 'ready', 'installing', 'error']
  const states = phases.map(phase => presentDesktopUpdate({ phase, version: '0.1.5-rc.2', percent: 58 }))
  await expect(JSON.stringify(states, null, 2) + '\n').toMatchFileSnapshot('./expected/update-status-zh.json')
})

it('keeps raw diagnostics out of error tooltips in both locales', () => {
  for (const messages of [en, zh]) {
    for (const failedOperation of ['check', 'download', 'install'] as const) {
      const state: DesktopUpdateState = { phase: 'error', failedOperation,
        message: 'net::ERR_CONNECTION_CLOSED\nHeaders: private\n' + 'at internal/path\n'.repeat(1000) }
      const presentation = presentDesktopUpdate(state)
      expect(presentation.failure).toBe(`${failedOperation}-network`)
      expect(JSON.stringify(presentation)).not.toContain('Headers')
      expect(JSON.stringify(presentation)).not.toContain('internal/path')
    }
    expect(desktopUpdateErrorSummary({ phase: 'error', failedOperation: 'check', message: '404 NoSuchKey' }, messages))
      .toBe(messages.updateCheckFailed)
    expect(desktopUpdateErrorSummary({ phase: 'error', failedOperation: 'download' }, messages))
      .toBe(messages.updateDownloadFailed)
    expect(desktopUpdateErrorSummary({ phase: 'error', failedOperation: 'install', preparationFailure: 'stop-failed',
      message: 'translated or changed copy', technicalDetails: 'private diagnostic' }, messages)).toBe(messages.updateStopFailed)
    for (const [preparationFailure, expected] of [
      ['fullscreen-timeout', messages.updateFullscreenTimeout],
      ['tasks-unavailable', messages.updateTasksUnavailable],
    ] as const) {
      expect(desktopUpdateErrorSummary({ phase: 'error', failedOperation: 'install', preparationFailure,
        message: 'different locale' }, messages)).toBe(expected)
    }
    expect(desktopUpdateErrorSummary({ phase: 'error', failedOperation: 'install', message: messages.updateStopFailed }, messages))
      .toBe(messages.updateInstallFailed)
    expect(desktopUpdateErrorSummary({ phase: 'error', failedOperation: 'install', message: 'internal failure',
      technicalDetails: 'private diagnostic' }, messages)).toBe(messages.updateInstallFailed)
  }
})

it('separates development-build unavailability from a packaged build without an update source', () => {
  for (const messages of [en, zh]) {
    expect(desktopUpdateErrorSummary({ phase: 'error', failedOperation: 'development' }, messages))
      .toBe(messages.updateDevelopmentUnavailable)
    expect(desktopUpdateErrorSummary({ phase: 'error', failedOperation: 'unavailable' }, messages))
      .toBe(messages.updateUnavailable)
    expect(desktopUpdateErrorSummary({ phase: 'error', failedOperation: 'development', message: 'internal diagnostic' }, messages))
      .not.toContain('internal diagnostic')
  }
  expect(presentDesktopUpdate({ phase: 'error', failedOperation: 'development' })).toEqual({
    phase: 'error',
    failure: 'development',
  })
  expect(presentDesktopUpdate({ phase: 'error', failedOperation: 'unavailable' })).toEqual({
    phase: 'error',
    failure: 'unavailable',
  })
})

it('reports the installed application version alongside update status when provided', () => {
  expect(presentDesktopUpdate({ phase: 'idle', latestVersion: '0.3.0-rc.4' }, '0.3.0-rc.4')).toEqual({
    phase: 'idle',
    currentVersion: '0.3.0-rc.4',
    latestVersion: '0.3.0-rc.4',
  })
  expect(presentDesktopUpdate({ phase: 'idle' }, '')).toEqual({ phase: 'idle' })
})

it('offers actionable filesystem recovery without exposing paths in the indicator', () => {
  for (const messages of [en, zh]) {
    for (const [downloadFailure, expected] of [
      ['space', messages.updateDownloadSpaceFailed],
      ['permission', messages.updateDownloadPermissionFailed],
      ['busy', messages.updateDownloadBusyFailed],
    ] as const) {
      const state: DesktopUpdateState = { phase: 'error', failedOperation: 'download', downloadFailure,
        technicalDetails: '/private/cache/new.zip', message: 'write failed' }
      expect(desktopUpdateErrorSummary(state, messages)).toBe(expected)
      expect(presentDesktopUpdate(state)).toEqual({ phase: 'error', failure: `download-${downloadFailure}` })
    }
  }
})
