// @vitest-environment jsdom
/** 登录恢复和页面改动自动同步的组件集成验证，不写入真实个人配置。 */
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { usePersonalConfig } from '../src/client/modules/personal-config/use-personal-config.ts'
const mock = vi.hoisted(() => ({
  load: vi.fn(), save: vi.fn(), logDirectory: vi.fn(), readPages: vi.fn(), writePages: vi.fn(), changed: new EventTarget(),
}))
vi.mock('../src/client/modules/business-forms/index.ts', () => ({ assistantAccountKey: async () => '2:1', createCredentialGuard: () => () => true }))
vi.mock('../src/client/modules/personal-pages/index.ts', () => ({ personalPagesChanged: mock.changed,
  readPersonalPages: mock.readPages, writePages: mock.writePages }))
vi.mock('../src/client/modules/personal-config/source.ts', () => ({ configurationSource: () => ({
  same: () => true, load: mock.load, save: mock.save, pending: () => undefined, cache: vi.fn(),
}), fetchLogDirectory: mock.logDirectory }))
const config = { schemaVersion: 1, appearance: { theme: 'dark', textSize: 'small' },
  assistant: { placement: 'floating', openOnEdge: false, closeOnKnowledge: true, hideOnLeave: false },
  personalPages: [], skills: [], agents: [] }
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
