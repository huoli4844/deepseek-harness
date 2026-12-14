// @vitest-environment jsdom
/** 验证真实浮窗的唤出、关闭、拖动以及按工作区打开会话；原生会话正文由槽位替身渲染。 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import type { WorkspaceSnapshot } from '@deepseek-ai/dsh-api-workspace-controller/client'
import type { SessionReference } from '@deepseek-ai/dsh-api-session-controller/client'
import type {} from '../src/client/index.ts'
import type { SessionAreaProps, PropsRenderFactories } from '@deepseek-ai/dsh-client-ui-slots/client'
import { HangyuAssistant } from '../src/client/HangyuAssistant.tsx'
import { AssistantWorkspaceDock } from '../src/client/AssistantWorkspaceDock.tsx'
import type { AssistantWorkspaceNavigation } from '../src/client/AssistantWorkspaceDock.tsx'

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
function mount(openWorkspace = vi.fn(async (): Promise<SessionReference> => ({ sessionId: 'chat-a' } as never))) {
  const snapshot = workspaceSnapshot()
  const openSession = vi.fn(async (): Promise<SessionReference> => ({ sessionId: 'historical-chat' } as never))
  return { openWorkspace, openSession, ...render(<HangyuAssistant useWorkspaces={selector => selector(snapshot)}
    openWorkspace={openWorkspace} openSession={openSession} SessionProvider={Provider}
    renderFactorySlot={factory} renderSlot={() => <><div>原生会话内容</div><AssistantWorkspaceDock renderFactorySlot={factory} /></>} />) }
}

it('右侧移入展开，手动关闭不会自动弹回，重新移入保留窗口位置', () => {
  mount()
  expect(screen.queryByRole('dialog', { name: '航宇智能问答' })).toBeNull()
  const edge = screen.getByRole('button', { name: '打开航宇智能问答' })
  fireEvent.pointerEnter(edge)
  const panel = screen.getByRole('dialog', { name: '航宇智能问答' })
  expect(screen.getByText('有什么可以帮你？')).toBeTruthy()
  expect(panel.textContent).not.toMatch(/README|manifest|本地文件|资料包/)
  const before = panel.style.left
  fireEvent.keyDown(screen.getByLabelText('拖动问答窗口'), { key: 'ArrowLeft' })
  expect(panel.style.left).not.toBe(before)
  const after = panel.style.left
  fireEvent.click(screen.getByRole('button', { name: '关闭航宇智能问答' }))
  expect(screen.queryByRole('dialog', { name: '航宇智能问答' })).toBeNull()
  fireEvent.pointerEnter(edge)
  expect(screen.getByRole('dialog', { name: '航宇智能问答' }).style.left).toBe(after)
})

it('选择工作区才能进入原生会话，新对话明确归属同一工作区', async () => {
  const { openWorkspace } = mount()
  fireEvent.click(screen.getByRole('button', { name: '打开航宇智能问答' }))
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

it('会话打开失败保留工作区并提供重试，不显示伪造回复', async () => {
  const openWorkspace = vi.fn(async (): Promise<SessionReference> => { throw new Error('连接暂不可用') })
  mount(openWorkspace)
  fireEvent.click(screen.getByRole('button', { name: '打开航宇智能问答' }))
  fireEvent.click(screen.getByRole('button', { name: '选择航宇运营' }))
  await screen.findByRole('alert')
  expect(screen.getByText('连接暂不可用')).toBeTruthy()
  expect(screen.queryByText('原生会话内容')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: '重试' }))
  await waitFor(() => { expect(openWorkspace).toHaveBeenCalledTimes(2) })
})

it('缩放后移动、关闭再打开仍保留尺寸', () => {
  mount()
  const trigger = screen.getByRole('button', { name: '打开航宇智能问答' })
  fireEvent.click(trigger)
  const panel = screen.getByRole('dialog', { name: '航宇智能问答' })
  const initialWidth = Number.parseFloat(panel.style.width)
  fireEvent.keyDown(screen.getByRole('button', { name: '调整问答窗口大小：左下角' }), { key: 'ArrowLeft' })
  const width = panel.style.width
  expect(Number.parseFloat(width)).toBeGreaterThan(initialWidth)
  fireEvent.keyDown(screen.getByLabelText('拖动问答窗口'), { key: 'ArrowLeft' })
  expect(panel.style.width).toBe(width)
  fireEvent.click(screen.getByRole('button', { name: '关闭航宇智能问答' }))
  fireEvent.click(trigger)
  expect(screen.getByRole('dialog', { name: '航宇智能问答' }).style.width).toBe(width)
})
