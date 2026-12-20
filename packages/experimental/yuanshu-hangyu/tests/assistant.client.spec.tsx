// @vitest-environment jsdom
/** 验证真实浮窗只由业务页签唤出、关闭、拖动以及按工作区打开会话；原生会话正文由槽位替身渲染。 */
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import type { WorkspaceSnapshot } from '@deepseek-ai/dsh-api-workspace-controller/client'
import type { SessionReference } from '@deepseek-ai/dsh-api-session-controller/client'
import type {} from '../src/client/index.ts'
import type { SessionAreaProps, PropsRenderFactories } from '@deepseek-ai/dsh-client-ui-slots/client'
vi.mock('@deepseek-ai/dsh-yuanshu-platform-core/client', async () => {
  const locale = await import('../../yuanshu-platform-core/src/client/shared/locale-context.tsx')
  return {
    ...locale,
    bindAssistantSession: vi.fn(async () => '5:1'),
    hasEnterpriseLogin: () => true,
  }
})
import { HangyuAssistant } from '../src/client/HangyuAssistant.tsx'
import { AssistantWorkspaceDock } from '../src/client/AssistantWorkspaceDock.tsx'
import type { AssistantWorkspaceNavigation } from '../src/client/AssistantWorkspaceDock.tsx'
import { TestLocaleScope } from './locale-scope.tsx'

afterEach(cleanup)

function workspaceSnapshot(): WorkspaceSnapshot {
  return { state: 'idle', phase: 'ready', error: null, archivedSessionIds: [], pinnedSessionIds: [], items: [
    { workspaceId: 'factory-a' as never, title: '航宇运营', path: '/work/hangyu', sessionIds: [], createdAt: '', updatedAt: '' },
    { workspaceId: 'factory-b' as never, title: '另一工作区', path: '/work/other', sessionIds: [], createdAt: '', updatedAt: '' },
  ] }
}
function Provider({ children }: SessionAreaProps) { return <>{children}</> }
const factory: PropsRenderFactories['renderFactorySlot'] = (_name, owner) => {
  if (!isNavigation(owner)) return null
  return <div aria-label="共用工作区弹窗">
    <button onClick={() => { void owner.createSession('factory-a' as never).catch(() => undefined) }}>选择航宇运营</button>
    <button onClick={() => { void owner.createSession('factory-b' as never).catch(() => undefined) }}>选择另一工作区</button>
    <button onClick={() => { void owner.openSession('historical-chat' as never).catch(() => undefined) }}>打开历史会话</button>
  </div>
}
function isNavigation(value: unknown): value is AssistantWorkspaceNavigation {
  return typeof value === 'object' && value !== null && 'createSession' in value && typeof value.createSession === 'function'
    && 'openSession' in value && typeof value.openSession === 'function'
}

/** 用智慧脑 iframe 的同源消息唤出浮窗；组件按文档中的帧匹配来源，派发后再移除避免残留。 */
function openViaBrainPage(): void {
  const frame = document.createElement('iframe')
  frame.title = '元枢智慧脑'
  document.body.append(frame)
  act(() => { window.dispatchEvent(new MessageEvent('message', { source: frame.contentWindow as MessageEventSource, origin: window.location.origin, data: { type: 'yuanshu-hangyu-open-chat' } })) })
  frame.remove()
}
function mount(openWorkspace = vi.fn(async (): Promise<SessionReference> => ({ sessionId: 'chat-a' } as never))) {
  const snapshot = workspaceSnapshot()
  const openSession = vi.fn(async (): Promise<SessionReference> => ({ sessionId: 'historical-chat' } as never))
  return { openWorkspace, openSession, ...render(<TestLocaleScope><HangyuAssistant useWorkspaces={selector => selector(snapshot)}
    openWorkspace={openWorkspace} openSession={openSession} SessionProvider={Provider}
    renderFactorySlot={factory} renderSlot={() => (
      <><div>原生会话内容</div><AssistantWorkspaceDock renderFactorySlot={factory} /></>
    )} /></TestLocaleScope>) }
}

it('默认对话不显示问答面板，业务页签内唤出，关闭后重新唤出保留窗口位置', () => {
  mount()
  expect(screen.queryByRole('dialog', { name: '航宇智能问答' })).toBeNull()
  expect(screen.queryByRole('button', { name: '打开航宇智能问答' })).toBeNull()
  openViaBrainPage()
  const panel = screen.getByRole('dialog', { name: '航宇智能问答' })
  expect(screen.getByText('有什么可以帮你？')).toBeTruthy()
  expect(panel.textContent).not.toMatch(/README|manifest|本地文件|资料包/)
  const before = panel.style.left
  fireEvent.keyDown(screen.getByLabelText('拖动问答窗口'), { key: 'ArrowLeft' })
  expect(panel.style.left).not.toBe(before)
  const after = panel.style.left
  expect(screen.queryByText('元枢智慧脑')).toBeNull()
  expect(screen.queryByRole('button', { name: '关闭航宇智能问答' })).toBeNull()
  fireEvent.keyDown(panel, { key: 'Escape' })
  expect(screen.queryByRole('dialog', { name: '航宇智能问答' })).toBeNull()
  openViaBrainPage()
  expect(screen.getByRole('dialog', { name: '航宇智能问答' }).style.left).toBe(after)
})

it('业务页签挂载收起浮窗，嵌入区域定位显示，卸载后默认对话不残留', () => {
  mount()
  openViaBrainPage()
  expect(screen.getByRole('dialog', { name: '航宇智能问答' })).toBeTruthy()
  act(() => { window.dispatchEvent(new MessageEvent('message', { source: window, origin: window.location.origin,
    data: { type: 'yuanshu-hangyu-assistant-embed', action: 'mode', enabled: true } })) })
  expect(screen.queryByRole('dialog', { name: '航宇智能问答' })).toBeNull()
  const frame = document.createElement('iframe')
  frame.setAttribute('data-hangyu-business-page', 'energy')
  document.body.append(frame)
  Object.defineProperty(frame, 'clientWidth', { value: 340 })
  Object.defineProperty(frame, 'clientHeight', { value: 420 })
  Object.defineProperty(frame, 'getBoundingClientRect', { value: () => ({ left: 0, top: 0, width: 340, height: 420 }) })
  act(() => { window.dispatchEvent(new MessageEvent('message', { source: frame.contentWindow as MessageEventSource,
    origin: window.location.origin, data: { type: 'yuanshu-hangyu-assistant-embed', action: 'open', rect: { x: 10, y: 12, width: 320, height: 400 } } })) })
  expect(screen.getByRole('dialog', { name: '航宇智能问答' }).style.width).toBe('320px')
  act(() => { window.dispatchEvent(new MessageEvent('message', { source: window, origin: window.location.origin,
    data: { type: 'yuanshu-hangyu-assistant-embed', action: 'mode', enabled: false } })) })
  expect(screen.queryByRole('dialog', { name: '航宇智能问答' })).toBeNull()
  frame.remove()
})

it('选择工作区才能进入原生会话，新对话明确归属同一工作区', async () => {
  const { openWorkspace } = mount()
  openViaBrainPage()
  expect(screen.queryByText('原生会话内容')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: '选择航宇运营' }))
  await screen.findByText('原生会话内容')
  expect(openWorkspace).toHaveBeenLastCalledWith('factory-a', true)
  expect(screen.queryByText('/work/hangyu')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: '新对话' }))
  await waitFor(() => { expect(openWorkspace).toHaveBeenLastCalledWith('factory-a', true) })
  await screen.findByText('原生会话内容')
  fireEvent.click(screen.getByRole('button', { name: '选择另一工作区' }))
  await waitFor(() => { expect(openWorkspace).toHaveBeenLastCalledWith('factory-b', true) })
})

it('打开问答会话后为当前员工绑定待办身份', async () => {
  const { bindAssistantSession } = await import('@deepseek-ai/dsh-yuanshu-platform-core/client')
  mount()
  openViaBrainPage()
  fireEvent.click(screen.getByRole('button', { name: '选择航宇运营' }))
  await screen.findByText('原生会话内容')
  await waitFor(() => { expect(bindAssistantSession).toHaveBeenCalledWith('chat-a', expect.any(AbortSignal)) })
})

it('会话打开失败保留工作区并提供重试，不显示伪造回复', async () => {
  const openWorkspace = vi.fn(async (): Promise<SessionReference> => { throw new Error('连接暂不可用') })
  mount(openWorkspace)
  openViaBrainPage()
  fireEvent.click(screen.getByRole('button', { name: '选择航宇运营' }))
  await screen.findByRole('alert')
  expect(screen.getByText('连接暂不可用')).toBeTruthy()
  expect(screen.queryByText('原生会话内容')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: '重试' }))
  await waitFor(() => { expect(openWorkspace).toHaveBeenCalledTimes(2) })
})

it('缩放后移动、关闭再打开仍保留尺寸', () => {
  mount()
  openViaBrainPage()
  const panel = screen.getByRole('dialog', { name: '航宇智能问答' })
  const initialWidth = Number.parseFloat(panel.style.width)
  fireEvent.keyDown(screen.getByRole('button', { name: '调整问答窗口大小：左下角' }), { key: 'ArrowLeft' })
  const width = panel.style.width
  expect(Number.parseFloat(width)).toBeGreaterThan(initialWidth)
  fireEvent.keyDown(screen.getByLabelText('拖动问答窗口'), { key: 'ArrowLeft' })
  expect(panel.style.width).toBe(width)
  fireEvent.keyDown(panel, { key: 'Escape' })
  openViaBrainPage()
  expect(screen.getByRole('dialog', { name: '航宇智能问答' }).style.width).toBe(width)
})
