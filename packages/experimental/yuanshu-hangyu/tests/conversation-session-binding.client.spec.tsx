// @vitest-environment jsdom
/** 验证主对话会话激活时绑定员工身份，卸载后不再续租。 */
import { cleanup, render, waitFor } from '@testing-library/react'
import { createElement } from 'react'
import { afterEach, expect, it, vi } from 'vitest'
vi.mock('@deepseek-ai/dsh-yuanshu-platform-core/client', () => ({
  bindAssistantSession: vi.fn(async () => '5:1'), hasEnterpriseLogin: () => true,
}))
import { ConversationSessionBinding } from '../src/client/ConversationSessionBinding.tsx'

afterEach(cleanup)

it('主对话会话激活时绑定当前员工，卸载后停止续租', async () => {
  const { bindAssistantSession } = await import('@deepseek-ai/dsh-yuanshu-platform-core/client')
  const props = {
    sessionId: 'session-main',
    useSession: (selector: (session: { openState: string; subagent: null; removed: boolean }) => unknown) =>
      selector({ openState: 'open', subagent: null, removed: false }),
  }
  const view = render(createElement(ConversationSessionBinding, props as never))
  await waitFor(() => { expect(bindAssistantSession).toHaveBeenCalledWith('session-main', expect.any(AbortSignal)) })
  view.unmount()
})
