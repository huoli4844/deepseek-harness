// @vitest-environment jsdom
/** 用合成分页响应验证同步协议，覆盖稀疏历史、撤回重建和错误游标。 */
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { ChatPanel } from '../src/client/modules/im/ChatPanel.tsx'
import { randomUUID } from '@deepseek-ai/dsh-util-crypto'
import { afterEach, expect, it, vi } from 'vitest'
import { createChatSource } from '../src/client/modules/im/source.ts'
import { mergePage } from '../src/client/modules/im/viewmodel.ts'
import type { Room } from '../src/client/modules/im/model.ts'

const membership = '69e6dffa-1c62-45d3-9d6c-6764daec5b28'
const room: Room = {
  id: 'dd40e066-fff8-4c9e-874a-0ef04a37dc08', kind: 'group', membership_id: membership,
  latest_seq: 9, first_seq: 2, read_seq: 1, revision: 2, name: '讨论组', notice: '', owner_id: 2,
  admin: false, count: 2, avatar: '', pinned: false, muted: false, mentioned: false,
  unread: 1, preview: '', updated_at: '2026-12-31T07:21:00Z',
}
const row = (seq: number) => ({ seq, conversation_id: room.id, message_id: randomUUID(),
  content: '正文', sender_name: '同事', sender_id: 2, sender_avatar: '', recalled: false, created_at: room.updated_at })
const page = { membership_id: membership, next_seq: 7, version: 1, reset: false, has_more: false,
  items: [row(2), row(7)], skipped_seq_count: 4, server_time: room.updated_at }
function setup(...responses: object[]) {
  localStorage.setItem('workbench-client-token', 'test')
  localStorage.setItem('yuanshu-active-tenant', '1')
  const fetcher = vi.fn<typeof fetch>(async () => Response.json({ code: 200, data: responses.shift() }))
  vi.stubGlobal('fetch', fetcher)
  return createChatSource()
}
afterEach(() => { vi.unstubAllGlobals(); localStorage.clear() })

it('首次页只计页内缺号，重建撤回后从确认进度补完增量页', async () => {
  const recalled = page.items.map(line => ({ ...line, recalled: true, content: '' }))
  const source = setup(page, { ...page, latest_seq: 9, reset: true, version: 2, items: recalled, has_more: true },
    { ...page, latest_seq: 9, version: 2, next_seq: 9, skipped_seq_count: 1, items: [row(9)] })
  const signal = new AbortController().signal
  const start = await source.sync(room, undefined, signal)
  const updated = await source.sync(room, start, signal)
  expect(updated.items.map(line => line.content)).toEqual(['', '', '正文'])
  expect(updated.next).toBe(9)
  expect(updated.clockOffset).toEqual(expect.any(Number))
})

it('保留旧版连续页，拒绝缺号不符、倒序、重复、空转及虚假推进', () => {
  const initial = mergePage(membership, undefined, page)
  const old = { ...page, skipped_seq_count: undefined, items: [row(8)], next_seq: 8 }
  expect(mergePage(membership, initial, old).next).toBe(8)
  expect(() => mergePage(membership, initial, { ...old, items: [row(9)], next_seq: 9 })).toThrow('gap')
  for (const bad of [ { ...page, skipped_seq_count: 5 }, { ...page, items: [row(7), row(7)] },
    { ...page, items: [row(8), row(7)] }, { ...page, latest_seq: 9 }, { ...page, next_seq: 8 } ]) {
    expect(() => mergePage(membership, undefined, bad)).toThrow()
  }
  expect(() => mergePage(membership, initial, { ...old, items: [] })).toThrow('cursor')
  expect(() => mergePage(membership, initial, { ...old, items: [], next_seq: 7, has_more: true })).toThrow('cursor')
})

it('不接收其他会话、本次入群前或不同成员期的消息', async () => {
  const signal = new AbortController().signal
  for (const data of [{ ...page, items: [row(1)] }, { ...page, membership_id: room.id },
    { ...page, items: [{ ...row(7), conversation_id: membership }] }]) {
    await expect(setup(data).sync(room, undefined, signal)).rejects.toThrow()
  }
  await expect(setup([row(1)]).older(room, 7, signal)).rejects.toThrow('history')
})

it('隐藏尾部或全部消息可结束同步，缺号数与终点不符时拒绝', async () => {
  const signal = new AbortController().signal
  const tail = { ...page, latest_seq: 9, next_seq: 9, skipped_seq_count: 6 }
  const empty = { ...tail, items: [], reset: true, version: 2, skipped_seq_count: 8 }
  const source = setup(tail, empty)
  const current = await source.sync(room, undefined, signal)
  expect(current.next).toBe(9)
  expect((await source.sync(room, current, signal)).items).toEqual([])
  await expect(setup({ ...empty, skipped_seq_count: 7 }).sync(room, current, signal)).rejects.toThrow('gap')
})

it('工作台打开引用操作后接到撤回，清除正文、菜单和输入区引用', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('WebSocket', class { addEventListener() {} close() {} })
  localStorage.setItem('workbench-client-token', 'synthetic')
  localStorage.setItem('yuanshu-active-tenant', '1')
  const host = document.createElement('div')
  document.body.appendChild(host)
  const root = createRoot(host)
  const message = row(7)
  let recalled = false
  const response = (url: string) => {
    if (url.endsWith('/settings')) return { enabled: true, user_id: 2, admin: false }
    if (url.endsWith('/ws-ticket')) return { ticket: 'test', session_id: 'session' }
    if (url.endsWith('/conversations')) return [{ ...room, kind: 'direct', revision: recalled ? 3 : 2 }]
    if (url.endsWith('/sync')) return { ...page, reset: recalled, version: recalled ? 2 : 1, skipped_seq_count: 0,
      items: [recalled ? { ...message, content: '', recalled: true } : message] }
    return true
  }
  vi.stubGlobal('fetch', async (url: string) => Response.json({ code: 200, data: response(url) }))
  const click = async (text: string) => {
    const button = [...host.querySelectorAll('button')].find(node => node.textContent.includes(text))
    expect(button).toBeDefined()
    await act(async () => { button?.click() })
  }
  const menu = async () => {
    await act(async () => { host.querySelector('article')?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true })) })
  }
  try {
    await act(async () => { root.render(createElement(ChatPanel, {})) })
    await click(room.name)
    await menu()
    expect(host.textContent).toContain('撤回')
    await click('引用回复')
    expect(host.querySelector('[aria-label="取消引用"]')).not.toBeNull()
    await menu()
    recalled = true
    await act(async () => { window.dispatchEvent(new Event('focus')) })
    expect(host.textContent).toContain('撤回了一条消息')
    expect(host.textContent).not.toContain(message.content)
    expect(host.querySelector('[role="menu"]')).toBeNull()
    expect(host.querySelector('[aria-label="取消引用"]')).toBeNull()
  } finally {
    await act(async () => { root.unmount() })
    host.remove()
  }
})
