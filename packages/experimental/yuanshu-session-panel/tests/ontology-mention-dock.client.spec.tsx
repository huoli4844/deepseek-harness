// @vitest-environment jsdom
/** 对话节点提示条验证：忽略历史消息、命中新文本后显示确认条并在确认时请求切换视图。 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
vi.mock('@deepseek-ai/dsh-yuanshu-platform-core/client', async () => ({
  ...(await import('../../yuanshu-platform-core/src/client/shared/locale-context.tsx')),
}))
import { OntologyMentionDock, type OntologyMentionDockProps } from '../src/client/ontology-flow/OntologyMentionDock.tsx'
import { PanelLocale } from './locale.client.tsx'

interface FakeMessage { readonly key: string; readonly seq: number; readonly text: string }
interface FakeChat { readonly order: readonly string[]; readonly nodes: { readonly values: () => readonly unknown[] } }

function chatOf(messages: readonly FakeMessage[]): FakeChat {
  return {
    order: messages.map(message => message.key),
    nodes: {
      values: () => messages.map(message => ({
        key: message.key,
        anchorSeq: message.seq,
        kind: 'user',
        data: { content: [{ type: 'text', text: message.text }] },
      })),
    },
  }
}

function dockProps(chat: FakeChat, blank: boolean, requestViewOpen: (view: string, focus: unknown) => boolean): OntologyMentionDockProps {
  return {
    useConversation: (selector: (snapshot: { views: { get: (key: string) => unknown } }) => unknown) =>
      selector({ views: { get: () => chat } }),
    useSession: (selector: (session: { blank: boolean }) => unknown) => selector({ blank }),
    requestViewOpen,
  } as never
}

afterEach(() => { cleanup(); vi.unstubAllGlobals() })

it('历史消息不触发提示，新消息命中节点后确认跳转并携带流程与节点', async () => {
  const payload = {
    flows: [{
      title: '采购业务链路 - 主流程',
      nodes: [{ id: '0', name: '请购管理', x: 0, y: 0 }],
      relations: [],
    }],
  }
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, status: 200, json: async () => payload })))
  const requestViewOpen = vi.fn(() => true)
  const history = chatOf([{ key: 'm1', seq: 1, text: '历史里提到请购管理' }])
  const view = render(<PanelLocale><OntologyMentionDock {...dockProps(history, false, requestViewOpen)} /></PanelLocale>)
  await waitFor(() => { expect(fetch).toHaveBeenCalled() })
  expect(screen.queryByText('查看流程')).toBeNull()
  const next = chatOf([
    { key: 'm1', seq: 1, text: '历史里提到请购管理' },
    { key: 'm2', seq: 2, text: '请购管理怎么生成采购订单' },
  ])
  view.rerender(<PanelLocale><OntologyMentionDock {...dockProps(next, false, requestViewOpen)} /></PanelLocale>)
  const open = await screen.findByRole('button', { name: '查看流程' })
  expect(document.body.textContent).toContain('采购业务链路 - 主流程')
  fireEvent.click(open)
  expect(requestViewOpen).toHaveBeenCalledWith('ontology-flow', {
    kind: 'ontology-flow-node', flowTitle: '采购业务链路 - 主流程', nodeId: '0', nodeName: '请购管理',
  })
  expect(screen.queryByText('查看流程')).toBeNull()
})
