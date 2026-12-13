// @vitest-environment jsdom
/** 平台智能体设置交互测试，注入数据源隔离后台与文件下载。 */
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { PlatformAgentSettingsPanel } from '../src/client/app/PlatformAgentSettingsPanel.tsx'
import { SettingsDialog, type WorkbenchSettingsSource } from '../src/client/app/SettingsDialog.tsx'
import { zh } from '../src/client/core/locales/locales.ts'

const t = (key: keyof typeof zh) => zh[key]
const rows = [{ code: 'remote-agent', name: '平台助手', description: '平台包说明', latestVersion: '2.0.0' }]
afterEach(() => { cleanup(); vi.restoreAllMocks() })

it('平台页显示包信息，下载完成前禁止重复点击，完成后显示回执', async () => {
  let complete: (() => void) | undefined
  const download = vi.fn(() => new Promise<void>((resolve) => { complete = resolve }))
  render(<PlatformAgentSettingsPanel source={{ loadRemoteAgents: async () => rows, downloadRemoteAgent: download }} t={t} />)
  expect(await screen.findByText('平台助手')).toBeDefined()
  expect(screen.getByText('2.0.0')).toBeDefined()
  expect(screen.getByText('平台包说明')).toBeDefined()
  const button = screen.getByRole('button', { name: '下载' })
  fireEvent.click(button)
  expect(download).toHaveBeenCalledWith('remote-agent', '2.0.0')
  expect(button.hasAttribute('disabled')).toBe(true)
  fireEvent.click(button)
  expect(download).toHaveBeenCalledTimes(1)
  complete?.()
  expect(await screen.findByRole('status')).toHaveProperty('textContent', '操作完成')
  expect(button.hasAttribute('disabled')).toBe(false)
})

it('下载失败保留列表并允许重试，不显示接口诊断', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const download = vi.fn().mockRejectedValueOnce(new Error('internal diagnostic')).mockResolvedValue(undefined)
  render(<PlatformAgentSettingsPanel source={{ loadRemoteAgents: async () => rows, downloadRemoteAgent: download }} t={t} />)
  fireEvent.click(await screen.findByRole('button', { name: '下载' }))
  expect(await screen.findByText('智能体操作失败')).toBeDefined()
  expect(screen.queryByText('internal diagnostic')).toBeNull()
  expect(screen.getByText('平台助手')).toBeDefined()
  fireEvent.click(screen.getByRole('button', { name: '下载' }))
  await waitFor(() => { expect(download).toHaveBeenCalledTimes(2) })
  expect(await screen.findByText('操作完成')).toBeDefined()
})

it('列表加载失败显示业务错误', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  render(<PlatformAgentSettingsPanel source={{ loadRemoteAgents: async () => { throw new Error('network') } }} t={t} />)
  expect(await screen.findByRole('alert')).toHaveProperty('textContent', '无法读取后台智能体')
})

it('后台空目录与未提供目录能力分别显示空状态和不可用提示', async () => {
  const view = render(<PlatformAgentSettingsPanel source={{ loadRemoteAgents: async () => [] }} t={t} />)
  expect(await screen.findByText('后台暂无智能体包')).toBeDefined()
  view.rerender(<PlatformAgentSettingsPanel source={undefined} t={t} />)
  expect(screen.getByText(zh['settings.unavailable'])).toBeDefined()
})

it('没有文件版本的智能体仍显示下载按钮并说明不可下载原因', async () => {
  render(<PlatformAgentSettingsPanel source={{ loadRemoteAgents: async () => [{ code: 'unreleased', name: '未发布助手', description: '' }] }} t={t} />)
  expect(await screen.findByText('未发布助手')).toBeDefined()
  expect(screen.getByRole('button', { name: '下载' }).hasAttribute('disabled')).toBe(true)
  expect(screen.getByText('暂无可下载的版本包')).toBeDefined()
})

it('设置中平台智能体页紧随平台技能包，切换回本机页不显示平台包', async () => {
  const loadRemote = vi.fn(async () => rows)
  const source: WorkbenchSettingsSource = {
    loadAgents: async () => [], loadPlugins: async () => [], loadSkills: async () => [],
    loadSkillPackages: async () => [], loadRemoteAgents: loadRemote,
    downloadSkillPackage: async () => {}, installSkillPackage: async () => '',
    uploadSkillPackage: async () => '', uploadLocalSkill: async () => '',
    uninstallLocalSkill: async () => {}, deleteSkillPackage: async () => {},
  }
  render(<SettingsDialog open onClose={() => {}} t={t} theme="light" resolvedTheme="light"
    onTheme={() => {}} textSize="normal" onTextSize={() => {}} source={source} />)
  const packages = screen.getByRole('tab', { name: '元枢平台技能包' })
  const platform = screen.getByRole('tab', { name: '元枢平台智能体' })
  expect(packages.nextElementSibling).toBe(platform)
  expect(loadRemote).not.toHaveBeenCalled()
  packages.focus()
  fireEvent.keyDown(packages, { key: 'ArrowDown' })
  expect(platform.getAttribute('aria-selected')).toBe('true')
  expect(document.activeElement).toBe(platform)
  expect(await screen.findByText('平台助手')).toBeDefined()
  fireEvent.click(screen.getByRole('tab', { name: '智能体' }))
  expect(await screen.findByText('本机没有已注册的智能体')).toBeDefined()
  expect(screen.queryByText('平台助手')).toBeNull()
  expect(loadRemote).toHaveBeenCalledTimes(2)
})


it('已上传但未发布的包可选择版本并下载', async () => {
  const download = vi.fn(async () => {})
  render(<PlatformAgentSettingsPanel source={{
    loadRemoteAgents: async () => [{ code: 'draft', name: '草稿包', description: '', versions: ['v1', 'v2'] }],
    downloadRemoteAgent: download,
  }} t={t} />)
  fireEvent.change(await screen.findByRole('combobox', { name: '智能体包版本' }), { target: { value: 'v2' } })
  fireEvent.click(screen.getByRole('button', { name: '下载' }))
  await waitFor(() => { expect(download).toHaveBeenCalledWith('draft', 'v2') })
})
