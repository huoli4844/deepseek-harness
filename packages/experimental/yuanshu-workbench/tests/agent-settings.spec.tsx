// @vitest-environment jsdom
/** 智能体设置页的下载、上传和卸载交互冒烟；用假数据源隔离真实网络。 */
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { AgentSettingsPanel } from '../src/client/app/AgentSettingsPanel.tsx'
import { zh } from '../src/client/core/locales/locales.ts'

afterEach(() => { cleanup(); vi.restoreAllMocks() })

it('本机页仅展示本机智能体，读取平台列表核对上传状态', async () => {
  const loadRemote = vi.fn(async () => [])
  const upload = vi.fn(async () => {})
  const uploadPreset = vi.fn(async () => {})
  const uninstall = vi.fn(async () => {})
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)
  const source = {
    loadAgents: async () => [{ id: 'built-in', name: '内置助手', isDefault: true }],
    loadLocalAgentPackages: async () => [{ code: 'local-agent', name: '本机助手', description: '', version: '1.0.0' }],
    loadRemoteAgents: loadRemote,
    uploadLocalAgent: upload,
    uploadPresetAgent: uploadPreset,
    uninstallLocalAgent: uninstall,
  }
  const t = (key: keyof typeof zh, values?: Readonly<Record<string, unknown>>) => Object.entries(values ?? {}).reduce(
    (result, [name, value]) => result.replaceAll(`{${name}}`, String(value)), zh[key],
  )
  render(<AgentSettingsPanel source={source} t={t} />)
  expect(await screen.findByText('内置助手')).toBeDefined()
  expect(screen.queryByText('元枢平台智能体包')).toBeNull()
  expect(screen.queryByRole('button', { name: '下载' })).toBeNull()
  expect(screen.queryByRole('combobox', { name: '选择要上传的智能体' })).toBeNull()
  const presetCard = screen.getByText('内置助手').closest('li')
  expect(presetCard).not.toBeNull()
  const presetUpload = within(presetCard!).getByRole('button', { name: '上传' })
  expect(presetCard?.firstElementChild?.lastElementChild).toBe(presetUpload)
  fireEvent.click(presetUpload)
  await waitFor(() => { expect(uploadPreset).toHaveBeenCalledWith('built-in') })
  const localCard = screen.getByText('本机助手').closest('li')
  const localUpload = within(localCard!).getByRole('button', { name: '上传' })
  expect(localCard?.firstElementChild?.lastElementChild).toBe(localUpload)
  fireEvent.click(localUpload)
  await waitFor(() => { expect(upload).toHaveBeenCalledWith('local-agent') })
  fireEvent.click(screen.getByRole('button', { name: '卸载' }))
  expect(confirm).toHaveBeenCalled()
  await waitFor(() => { expect(uninstall).toHaveBeenCalledWith('local-agent') })
  expect(loadRemote).toHaveBeenCalled()
})

it('没有独立智能体包时隐藏整个本机智能体包分区', async () => {
  const t = (key: keyof typeof zh) => zh[key]
  render(<AgentSettingsPanel source={{
    loadAgents: async () => [],
    loadLocalAgentPackages: async () => [],
    loadRemoteAgents: async () => [],
  }} t={t} />)
  expect(await screen.findByText('本机没有已注册的智能体')).toBeDefined()
  expect(screen.queryByText('本机智能体包')).toBeNull()
  expect(screen.queryByText('本机没有可管理的智能体包')).toBeNull()
})


it('平台已有同编码智能体时保留已同步标记并允许再次上传', async () => {
  const uploadPreset = vi.fn(async () => {})
  const uploadLocal = vi.fn(async () => {})
  render(<AgentSettingsPanel source={{
    loadAgents: async () => [{ id: 'preset', name: '预设助手', isDefault: false }],
    loadLocalAgentPackages: async () => [{ code: 'local', name: '本机助手', description: '', version: '1.0.0' }],
    loadRemoteAgents: async () => [
      { code: 'preset', name: '不同显示名称', description: '' },
      { code: 'local', name: '平台本机包', description: '' },
    ],
    uploadPresetAgent: uploadPreset, uploadLocalAgent: uploadLocal,
  }} t={(key: keyof typeof zh) => zh[key]} />)
  await waitFor(() => { expect(screen.getAllByText('已同步')).toHaveLength(2) })
  const presetCard = screen.getByText('预设助手').closest('li')!
  const localCard = screen.getByText('本机助手').closest('li')!
  fireEvent.click(within(presetCard).getByRole('button', { name: '上传' }))
  await waitFor(() => { expect(uploadPreset).toHaveBeenCalledWith('preset') })
  await waitFor(() => { expect(within(localCard).getByRole('button', { name: '上传' }).hasAttribute('disabled')).toBe(false) })
  fireEvent.click(within(localCard).getByRole('button', { name: '上传' }))
  await waitFor(() => { expect(uploadLocal).toHaveBeenCalledWith('local') })
  expect(screen.getAllByText('已同步')).toHaveLength(2)
})

it('上传成功后重新查询平台列表并显示已同步', async () => {
  let uploaded = false
  render(<AgentSettingsPanel source={{
    loadAgents: async () => [{ id: 'preset', name: '助手', isDefault: false }],
    loadRemoteAgents: async () => uploaded ? [{ code: 'preset', name: '助手', description: '' }] : [],
    uploadPresetAgent: async () => { uploaded = true },
  }} t={(key: keyof typeof zh) => zh[key]} />)
  fireEvent.click(await screen.findByRole('button', { name: '上传' }))
  expect(await screen.findByText('已同步')).toBeDefined()
})
