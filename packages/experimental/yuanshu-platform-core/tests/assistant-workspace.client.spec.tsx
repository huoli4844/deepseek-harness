// @vitest-environment jsdom
/** 验证输入区工作区选择器的局部挂载、浮层关闭和切换；不调用真实后台。 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { brandString } from '@deepseek-ai/dsh-brand'
import type { EnvironmentId, WorkspaceId, WorkspaceSnapshot } from '@deepseek-ai/dsh-api-workspace-controller/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { SessionSummary } from '@deepseek-ai/dsh-api-session-controller/client'
import type { PropsRenderFactories } from '@deepseek-ai/dsh-client-ui-slots/client'
import { AssistantWorkspaceDock, AssistantWorkspaceProvider } from '../src/client/app/AssistantWorkspace.tsx'
import { RailWorkspaceTree } from '../src/client/app/RailWorkspaceTree.tsx'
import { workspaceTreeGroups } from '../src/client/app/workspace-tree-viewmodel.ts'
import { zh } from '../src/client/core/locales/locales.ts'

const workspaceId = brandString<WorkspaceId>('workspace-test')
const environmentId = brandString<EnvironmentId>('environment-test')
const sessionId = brandString<SessionId>('session-test')
const session: SessionSummary = { id: sessionId, title: '工作记录', displayTitle: '工作记录',
  running: false, retainedBy: {}, blank: false, updatedAt: 0 }
const strings: Readonly<Record<string, string>> = zh
const t = (key: string) => strings[key] ?? key
const snapshot: WorkspaceSnapshot = {
  items: [{ workspaceId, defaultEnvironmentId: environmentId, path: '/workspace/test',
    title: '一个很长的工作区名称用于验证目录与会话不丢失', sessionIds: [sessionId],
    createdAt: '2026-11-27T00:00:00Z', updatedAt: '2026-11-27T00:00:00Z' }],
  archivedSessionIds: [], pinnedSessionIds: [], phase: 'ready', state: 'idle', error: null,
}

afterEach(cleanup)

it('与本地侧栏一致地隐藏空白及归档会话，并显示未分组', () => {
  const blank = brandString<SessionId>('blank')
  const archived = brandString<SessionId>('archived')
  const loose = brandString<SessionId>('loose')
  const side = brandString<SessionId>('side')
  const row = (id: SessionId, title: string, extras: Partial<SessionSummary> = {}): SessionSummary => ({
    id, title, displayTitle: title, running: false, retainedBy: {}, blank: false, updatedAt: 0, ...extras,
  })
  const groups = workspaceTreeGroups({ ...snapshot, items: [{ ...snapshot.items[0]!,
    sessionIds: [sessionId, blank, archived] }], archivedSessionIds: [archived] }, {
    ids: [sessionId, blank, archived, loose, side],
    byId: { [sessionId]: session, [blank]: row(blank, '', { blank: true }),
      [archived]: row(archived, '已归档'), [loose]: row(loose, '未分组会话'),
      [side]: row(side, '侧会话', { origin: 'side' }) },
  })
  expect(groups.map(group => group.sessionIds)).toEqual([[sessionId], [loose]])
  expect(groups[1]?.workspace).toBeUndefined()
})

function fixture() {
  const openSession = vi.fn(async (_id: SessionId) => {})
  const createSession = vi.fn(async (_id: WorkspaceId | undefined) => {})
  const renderFactorySlot = vi.fn<PropsRenderFactories['renderFactorySlot']>(() => null)
  const view = render(<aside data-testid="rail" style={{ overflow: 'hidden', width: 280 }}>
    <AssistantWorkspaceProvider control={
      <RailWorkspaceTree t={t} workspaces={snapshot} currentSessionId={sessionId}
        openSession={openSession} createSession={createSession} renderFactorySlot={renderFactorySlot} />
    }>
      <div data-testid="composer"><AssistantWorkspaceDock /><textarea aria-label="消息" /></div>
    </AssistantWorkspaceProvider>
  </aside>)
  return { ...view, openSession, createSession, renderFactorySlot }
}

it('输入区只显示当前工作区名称，没有图标、箭头和下拉菜单', () => {
  fixture()
  const trigger = within(screen.getByTestId('composer')).getByRole('button', { name: snapshot.items[0]!.title })
  expect(trigger.querySelector('svg')).toBeNull()
  expect(screen.queryByRole('combobox')).toBeNull()
  expect(screen.queryByRole('menu')).toBeNull()
})

it('点击后在独立弹窗挂载原生列表工厂，不复制工作区行操作', () => {
  const { renderFactorySlot } = fixture()
  fireEvent.click(screen.getByRole('button', { name: snapshot.items[0]!.title }))
  const dialog = screen.getByRole('dialog', { name: '工作区' })
  expect(screen.getByTestId('rail').contains(dialog)).toBe(false)
  expect(renderFactorySlot).toHaveBeenLastCalledWith('workspace.browser', expect.objectContaining({ wide: true, embedded: true }))
  expect(screen.queryByRole('combobox')).toBeNull()
  expect(screen.queryByRole('navigation')).toBeNull()
})

it('关闭弹窗返回名称按钮焦点', async () => {
  fixture()
  const trigger = screen.getByRole('button', { name: snapshot.items[0]!.title })
  fireEvent.click(trigger)
  fireEvent.keyDown(document.activeElement ?? trigger, { key: 'Escape' })
  await waitFor(() => { expect(screen.queryByRole('dialog')).toBeNull() })
  expect(document.activeElement).toBe(trigger)
})
