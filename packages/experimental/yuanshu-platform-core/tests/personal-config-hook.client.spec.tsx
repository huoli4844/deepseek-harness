// @vitest-environment jsdom
/** 登录恢复和页面改动自动同步的组件集成验证，不写入真实个人配置。 */
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { usePersonalConfig } from '../src/client/modules/personal-config/use-personal-config.ts'
import type { PersonalConfiguration } from '../src/client/modules/personal-config/model.ts'
const mock = vi.hoisted(() => ({
  load: vi.fn(), save: vi.fn(), logDirectory: vi.fn(), readPages: vi.fn(), writePages: vi.fn(), changed: new EventTarget(),
}))
vi.mock('../src/client/modules/business-forms/index.ts', () => ({ assistantAccountKey: async () => '2:1', createCredentialGuard: () => () => true }))
vi.mock('../src/client/modules/personal-pages/index.ts', () => ({ personalPagesChanged: mock.changed,
  readPersonalPages: mock.readPages, writePages: mock.writePages }))
vi.mock('../src/client/modules/personal-config/source.ts', () => ({ configurationSource: () => ({
  same: () => true, load: mock.load, save: mock.save, pending: () => undefined, cache: vi.fn(),
}), fetchLogDirectory: mock.logDirectory }))
const config: PersonalConfiguration = { schemaVersion: 1, appearance: { theme: 'dark', textSize: 'small' },
  assistant: { placement: 'floating', openOnEdge: false, closeOnKnowledge: true, hideOnLeave: false },
  sidebar: { unpinned: [], order: [], moreHidden: false }, personalPages: [], skills: [], agents: [] }
afterEach(() => { cleanup(); vi.clearAllMocks() })
it('登录后应用云端主题字体，用户修改和个人页变化保存至同一配置', async () => {
  mock.load.mockResolvedValue({ id: '7', config }); mock.save.mockResolvedValue('7')
  mock.logDirectory.mockResolvedValue(undefined)
  mock.readPages.mockResolvedValue([]); mock.writePages.mockResolvedValue([])
  const onTheme = vi.fn(), onTextSize = vi.fn(), onAssistant = vi.fn()
  const { result } = renderHook(() => usePersonalConfig({ theme: 'light', textSize: 'normal',
    assistant: { placement: 'embedded', openOnEdge: false, closeOnKnowledge: false, hideOnLeave: false },
    onTheme, onTextSize, onAssistant }))
  await waitFor(() => { expect(onTheme).toHaveBeenCalledWith('dark') })
  expect(onTextSize).toHaveBeenCalledWith('small')
  expect(onAssistant).toHaveBeenCalledWith(config.assistant)
  expect(mock.save).not.toHaveBeenCalled()
  act(() => { result.current.theme('pine') })
  act(() => { result.current.retry() })
  await waitFor(() => { expect(mock.save).toHaveBeenCalledWith('7', expect.objectContaining({ appearance: { theme: 'pine', textSize: 'small' } })) })
  const page = { id: 'page1', name: '项目概览', widgets: [{ id: 'head', type: 'headcount' }] }
  mock.readPages.mockResolvedValue([page])
  act(() => { mock.changed.dispatchEvent(new Event('change')) })
  await waitFor(() => { expect(result.current.value?.personalPages).toEqual([page]) })
  act(() => { result.current.retry() })
  await waitFor(() => { expect(mock.save).toHaveBeenLastCalledWith('7', expect.objectContaining({ personalPages: [page] })) })
})

it('云端侧栏偏好恢复到本机，本机偏好变化同步保存到个人配置', async () => {
  localStorage.clear()
  const sidebar = { unpinned: ['plugins'], order: ['tasks', 'notes'], moreHidden: true }
  mock.load.mockResolvedValue({ id: '7', config: { ...config, sidebar } })
  mock.save.mockResolvedValue('7')
  mock.readPages.mockResolvedValue([]); mock.writePages.mockResolvedValue([])
  const { result } = renderHook(() => usePersonalConfig({ theme: 'light', textSize: 'normal',
    assistant: config.assistant, onTheme: vi.fn(), onTextSize: vi.fn(), onAssistant: vi.fn() }))
  await waitFor(() => { expect(result.current.value?.sidebar).toEqual(sidebar) })
  expect(JSON.parse(localStorage.getItem('dsh.sidebar.panel-display.v1') ?? 'null')).toEqual(sidebar)
  expect(mock.save).not.toHaveBeenCalled()

  const next = { unpinned: ['plugins', 'doclib'], order: [], moreHidden: false }
  localStorage.setItem('dsh.sidebar.panel-display.v1', JSON.stringify(next))
  act(() => { window.dispatchEvent(new Event('dsh:sidebar-panel-display-changed')) })
  await waitFor(() => { expect(result.current.value?.sidebar).toEqual(next) })
  act(() => { result.current.retry() })
  await waitFor(() => { expect(mock.save).toHaveBeenLastCalledWith('7', expect.objectContaining({ sidebar: next })) })
})

it('旧版云端配置缺少侧栏偏好时沿用本机偏好并上传', async () => {
  localStorage.clear()
  localStorage.setItem('dsh.sidebar.panel-display.v1', JSON.stringify({ unpinned: ['plugins'], order: [], moreHidden: false }))
  const { sidebar: _omit, ...legacy } = config
  mock.load.mockResolvedValue({ id: '7', config: legacy })
  mock.save.mockResolvedValue('7')
  mock.readPages.mockResolvedValue([]); mock.writePages.mockResolvedValue([])
  renderHook(() => usePersonalConfig({ theme: 'light', textSize: 'normal',
    assistant: config.assistant, onTheme: vi.fn(), onTextSize: vi.fn(), onAssistant: vi.fn() }))
  await waitFor(() => { expect(mock.save).toHaveBeenCalledWith('7', expect.objectContaining({
    sidebar: { unpinned: ['plugins'], order: [], moreHidden: false },
  })) })
})

it('把宿主日志目录地址写入个人配置并同步', async () => {
  mock.load.mockResolvedValue({ id: '9', config })
  mock.save.mockResolvedValue('9')
  mock.logDirectory.mockResolvedValue('/Users/example/.dsh/logs')
  mock.readPages.mockResolvedValue([]); mock.writePages.mockResolvedValue([])
  const onTheme = vi.fn(), onTextSize = vi.fn(), onAssistant = vi.fn()
  const { result } = renderHook(() => usePersonalConfig({ theme: 'light', textSize: 'normal',
    assistant: { placement: 'embedded', openOnEdge: false, closeOnKnowledge: false, hideOnLeave: false },
    onTheme, onTextSize, onAssistant }))
  await waitFor(() => { expect(result.current.value?.logging).toEqual({ directory: '/Users/example/.dsh/logs' }) })
  await waitFor(() => {
    expect(mock.save).toHaveBeenCalledWith('9', expect.objectContaining({
      logging: { directory: '/Users/example/.dsh/logs' },
    }))
  })
})
