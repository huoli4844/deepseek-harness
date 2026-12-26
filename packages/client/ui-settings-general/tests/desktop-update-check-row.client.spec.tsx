// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useSyncExternalStore } from 'react'
import { afterEach, expect, it, vi } from 'vitest'
import { allowAllAccess, contextMenuHook, responsiveHooks, themeHooks } from '@deepseek-ai/dsh-client-test-runtime'
import type { GlobalStandardProps, PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import { DesktopUpdateCheckRow } from '../src/client/DesktopUpdateCheckRow.tsx'
import { DesktopUpdateSource } from '../src/client/desktop-update-source.ts'
import type { DesktopUpdateBridge, DesktopUpdatePresentation } from '../src/types.ts'
import { zh } from '../src/client/locales.ts'

const unusedHook = (() => { throw new Error('unused by update check row') }) as never
type AttentionSnapshot = Parameters<GlobalStandardProps['useSessionStatus']>[0] extends (selector: (state: infer S) => unknown) => unknown ? S : never
const usePanelInfo: GlobalStandardProps['usePanelInfo'] = selector => selector({ activePanelId: null })
const useResource = (() => ({ status: 'none' as const, value: undefined, failure: undefined, reload: () => {} })) as GlobalStandardProps['useResource']
const useSessionStatus: GlobalStandardProps['useSessionStatus'] = selector => selector({} as AttentionSnapshot)
const kit = {
  useSessions: unusedHook, useSessionStatus,
  usePanelInfo, useSessionRetainInfo: () => undefined, useResource, useWorkspaces: unusedHook,
  ...allowAllAccess,
  useContextMenu: contextMenuHook(),
  ...responsiveHooks(), ...themeHooks(),
}

afterEach(() => { cleanup() })

type SettingsTranslate = PropsLocale<'settings'>['t']

function translate(dictionary: typeof zh): SettingsTranslate {
  const messages: Readonly<Record<string, string>> = dictionary
  return (key, params) => Object.entries(params ?? {})
    .reduce((message, [name, value]) => message.replaceAll(`{${name}}`, String(value)), messages[key] ?? key)
}

function fixture(checkResult: DesktopUpdatePresentation | Error) {
  let listener: ((state: DesktopUpdatePresentation) => void) | undefined
  const unsubscribe = vi.fn()
  const open = vi.fn(async () => {})
  const check = vi.fn(async () => {
    if (checkResult instanceof Error) throw checkResult
    const result = { currentVersion: '0.3.0-rc.4', ...checkResult }
    listener?.(result)
    return result
  })
  const bridge: DesktopUpdateBridge = {
    status: async () => ({ phase: 'idle', currentVersion: '0.3.0-rc.4' }),
    check,
    open,
    subscribe: (next) => { listener = next; return unsubscribe },
  }
  const source = new DesktopUpdateSource(bridge)
  const subscribe = (notify: () => void) => source.store.subscribe(notify)
  function Row() {
    return <DesktopUpdateCheckRow
      {...kit}
      t={translate(zh)}
      useDesktopUpdate={selector => useSyncExternalStore(subscribe, () => selector(source.store.getSnapshot()))}
      check={() => source.check()}
      open={() => { source.open() }}
    />
  }
  const view = render(<Row />)
  return { view, source, check, open }
}

it('checks updates, shows the new version and release notes, and offers download and install', async () => {
  const f = fixture({
    phase: 'available',
    version: '0.3.0-rc.5',
    latestVersion: '0.3.0-rc.5',
    releaseName: 'v0.3.0-rc.5',
    releaseNotes: '## 0.3.0-rc.5\n- 新增检查更新按钮',
  })
  try {
    await act(async () => {})
    expect(screen.getByText('当前版本：0.3.0-rc.4')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '检查更新' }))
    await act(async () => {})
    expect(f.check).toHaveBeenCalledOnce()
    expect(screen.getByText('当前版本：0.3.0-rc.4')).toBeTruthy()
    expect(screen.getByRole('status').textContent).toBe('发现新版本：0.3.0-rc.5')
    expect(screen.getByText('版本说明 · 0.3.0-rc.5')).toBeTruthy()
    expect(screen.getByText(/新增检查更新按钮/u)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '下载并安装' }))
    await act(async () => {})
    expect(f.open).toHaveBeenCalledOnce()
  } finally {
    f.source.dispose()
  }
})

it('shows up-to-date status and the release notes of the served current version', async () => {
  const f = fixture({
    phase: 'idle',
    latestVersion: '0.3.0-rc.4',
    releaseName: 'v0.3.0-rc.4',
    releaseNotes: '当前版本说明',
  })
  try {
    fireEvent.click(screen.getByRole('button', { name: '检查更新' }))
    await act(async () => {})
    expect(screen.getByRole('status').textContent).toBe('当前已是最新版本')
    expect(screen.getByText('当前版本说明')).toBeTruthy()
    expect(screen.queryByRole('button', { name: '下载并安装' })).toBeNull()
  } finally {
    f.source.dispose()
  }
})

it('shows a check failure when the shell bridge rejects', async () => {
  const f = fixture(new Error('IPC failed'))
  try {
    fireEvent.click(screen.getByRole('button', { name: '检查更新' }))
    await act(async () => {})
    expect(screen.getByRole('alert').textContent).toBe('检查更新失败，请稍后重试。')
  } finally {
    f.source.dispose()
  }
})

it('shows development build copy when the shell reports an unsupported development build', async () => {
  const f = fixture({ phase: 'error', failure: 'development' })
  try {
    fireEvent.click(screen.getByRole('button', { name: '检查更新' }))
    await act(async () => {})
    expect(screen.getByRole('alert').textContent).toBe('当前为开发构建，不支持在线更新；请使用安装包版本。')
  } finally {
    f.source.dispose()
  }
})

it('keeps the missing-source copy for a packaged build without an update source', async () => {
  const f = fixture({ phase: 'error', failure: 'unavailable' })
  try {
    fireEvent.click(screen.getByRole('button', { name: '检查更新' }))
    await act(async () => {})
    expect(screen.getByRole('alert').textContent).toBe('暂时无法更新：当前构建未配置软件更新地址。')
  } finally {
    f.source.dispose()
  }
})
