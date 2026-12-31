// @vitest-environment jsdom
/** 用合成账号检查跨端增量、撤回、租户切换和展示，不连接业务服务。 */
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { it, expect, vi, afterEach } from 'vitest'
import { ChatPanel } from '../src/client/modules/im/ChatPanel.tsx'
import { mergePage } from '../src/client/modules/im/viewmodel.ts'
import { createChatSource } from '../src/client/modules/im/source.ts'

const member = 'b6acf4bb-4746-4a10-a120-e72560cb93c6'
const item = { message_id: '504af757-30c3-4619-98be-12675816ffff', sender_name: '员工', seq: 1,
  content: '一条消息', recalled: false, created_at: '2026-12-01T01:00:00Z' }
const page = { membership_id: member, version: 1, next_seq: 1, reset: false, has_more: false, items: [item] }
afterEach(() => { vi.unstubAllGlobals(); localStorage.clear() })
it('同一成员期内增量无重复，撤回清理旧消息，拒绝跨成员期或跳号', () => {
  const initial = mergePage(member, undefined, page)
  expect(mergePage(member, initial, { ...page, items: [] }).items).toEqual([item])
  expect(mergePage(member, initial, { ...page, reset: true, version: 2, items: [
    { ...item, recalled: true, content: '' },
  ] }).items[0]?.content).toBe('')
  expect(() => mergePage('other', initial, page)).toThrow()
  expect(() => mergePage(member, initial, { ...page, next_seq: 3, items: [{ ...item, seq: 3 }] })).toThrow()
})
it('同源代理带员工身份，切租户丢弃在途返回', async () => {
  localStorage.setItem('workbench-client-token', 'test')
  localStorage.setItem('yuanshu-active-tenant', '4')
  const req = vi.fn<typeof fetch>(async () => Response.json({ code: 200, data: [] }))
  vi.stubGlobal('fetch', req)
  const source = createChatSource()
  const signal = new AbortController().signal
  expect(await source.list(signal)).toEqual([])
  expect(req.mock.calls[0]?.[0]).toBe('/yuanshu-api/api/v1/im/conversations')
  expect(req.mock.calls[0]?.[1]?.headers).toMatchObject({ authorization: 'Bearer test', 'X-Active-Tenant': '4' })
  const late = source.list(signal)
  localStorage.setItem('yuanshu-active-tenant', '7')
  await expect(late).rejects.toThrow('identity')
})
it('工作台首次挂载时不展示虚构消息', () => {
  expect(renderToString(createElement(ChatPanel))).toContain('正在加载会话')
})
it('两次长轮询都声明 DSH 并复用同一个安装标识', async () => {
  localStorage.setItem('workbench-client-token', 'test')
  localStorage.setItem('yuanshu-active-tenant', '4')
  const req = vi.fn<typeof fetch>(async () => Response.json({ code: 200, data: { changed: true, session_id: 'synthetic' } }))
  vi.stubGlobal('fetch', req)
  const signal = new AbortController().signal
  await createChatSource().wait(signal)
  await createChatSource().wait(signal)
  const [path, options] = req.mock.calls[0]!
  expect(path).toBe('/yuanshu-api/api/v1/im/changes')
  expect(options?.method).toBe('POST')
  expect(options?.body).toBe(req.mock.calls[1]?.[1]?.body)
  expect(options?.body).toMatch(/^{"client_type":"dsh","device_id":"[0-9a-f-]{36}"}$/)
})
