// @vitest-environment jsdom
/** 智能体设置页的下载、上传和卸载交互冒烟；用假数据源隔离真实网络。 */
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { AgentSettingsPanel } from '../src/client/app/AgentSettingsPanel.tsx'
import { zh } from '../src/client/core/locales/locales.ts'

afterEach(() => { cleanup(); vi.restoreAllMocks() })

it('后台包可下载，本机独立包可上传并在确认后卸载', async () => {
  const download = vi.fn(async () => {})
  const upload = vi.fn(async () => {})
  const uploadPreset = vi.fn(async () => {})
  const uninstall = vi.fn(async () => {})
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)
  const source = {
    loadAgents: async () => [{ id: 'built-in', name: '内置助手', isDefault: true }],
    loadLocalAgentPackages: async () => [{ code: 'local-agent', name: '本机助手', description: '', version: '1.0.0' }],
    loadRemoteAgents: async () => [{ code: 'remote-agent', name: '平台助手', description: '', latestVersion: '2.0.0' }],
    downloadRemoteAgent: download,
    uploadLocalAgent: upload,
    uploadPresetAgent: uploadPreset,
    uninstallLocalAgent: uninstall,
  }
  const t = (key: keyof typeof zh, values?: Readonly<Record<string, unknown>>) => Object.entries(values ?? {}).reduce(
    (result, [name, value]) => result.replaceAll(`{${name}}`, String(value)), zh[key],
  )
  render(<AgentSettingsPanel source={source} t={t} />)
  expect(await screen.findByText('内置助手')).toBeDefined()
  expect(await screen.findByText('平台助手')).toBeDefined()
  expect(screen.queryByRole('combobox', { name: '选择要上传的智能体' })).toBeNull()
  const presetCard = screen.getByText('内置助手').closest('li')
  expect(presetCard).not.toBeNull()
  const presetUpload = within(presetCard!).getByRole('button', { name: '上传' })
  expect(presetCard?.firstElementChild?.lastElementChild).toBe(presetUpload)
  fireEvent.click(presetUpload)
  await waitFor(() => { expect(uploadPreset).toHaveBeenCalledWith('built-in') })
  fireEvent.click(screen.getByRole('button', { name: '下载' }))
  await waitFor(() => { expect(download).toHaveBeenCalledWith('remote-agent', '2.0.0') })
  const localCard = screen.getByText('本机助手').closest('li')
  const localUpload = within(localCard!).getByRole('button', { name: '上传' })
  expect(localCard?.firstElementChild?.lastElementChild).toBe(localUpload)
  fireEvent.click(localUpload)
  await waitFor(() => { expect(upload).toHaveBeenCalledWith('local-agent') })
  fireEvent.click(screen.getByRole('button', { name: '卸载' }))
  expect(confirm).toHaveBeenCalled()
  await waitFor(() => { expect(uninstall).toHaveBeenCalledWith('local-agent') })
})

it('没有独立智能体包时隐藏整个本机智能体包分区', async () => {
  const t = (key: keyof typeof zh) => zh[key]
  render(<AgentSettingsPanel source={{
    loadAgents: async () => [],
    loadLocalAgentPackages: async () => [],
    loadRemoteAgents: async () => [],
  }} t={t} />)
  expect(await screen.findByText('后台暂无智能体包')).toBeDefined()
  expect(screen.queryByText('本机智能体包')).toBeNull()
  expect(screen.queryByText('本机没有可管理的智能体包')).toBeNull()
})
