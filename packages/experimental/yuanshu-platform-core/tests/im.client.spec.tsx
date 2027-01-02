// @vitest-environment jsdom
/** 用合成账号检查跨端增量、撤回、租户切换、列表筛选和新界面展示，不连接业务服务。 */
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { it, expect, vi, afterEach } from 'vitest'
import { ChatPanel } from '../src/client/modules/im/ChatPanel.tsx'
import { ContactCard } from '../src/client/modules/im/ContactCard.tsx'
import { ContactsPane } from '../src/client/modules/im/ContactsPane.tsx'
import { ConversationList, RowMenu } from '../src/client/modules/im/ConversationList.tsx'
import { GroupAvatar, clearGroupAvatarCache, groupLayout } from '../src/client/modules/im/GroupAvatar.tsx'
import { Avatar } from '../src/client/modules/im/Avatar.tsx'
import { ComposerTools } from '../src/client/modules/im/ComposerTools.tsx'
import { StatusPane } from '../src/client/modules/im/StatusPane.tsx'
import { mergePage, filterRooms, splitPinned, groupDirectory, filterPeople, formatSize, quoteSummary }
  from '../src/client/modules/im/viewmodel.ts'
import { needsDivider, formatDivider, formatDay, formatClock } from '../src/client/modules/im/viewmodel.ts'
import { IMAGE_VIEW_FIT, IMAGE_ZOOM_MAX, IMAGE_ZOOM_MIN, rotateImageView, zoomImageAt }
  from '../src/client/modules/im/viewmodel.ts'
import { clampListWidth, LIST_WIDTH_MAX, LIST_WIDTH_MIN } from '../src/client/modules/im/viewmodel.ts'
import { downloadStrategy, isImageLine, isVideoLine, isVoice, mediaItems } from '../src/client/modules/im/viewmodel.ts'
import { capCachedItems, clearMessageCache, ensureCacheOwner, listSavedFiles, loadCachedState, loadChatFolder,
  nativeFiles, recordSavedFile, savedFilePath, saveCachedState, saveChatFolder }
  from '../src/client/modules/im/chat-store.ts'
import { ImSettings } from '../src/client/modules/im/ImSettings.tsx'
import { MessageMenu, ThreadView, TimeDivider } from '../src/client/modules/im/ThreadView.tsx'
import { FilesDrawer } from '../src/client/modules/im/FilesDrawer.tsx'
import { MembersDrawer } from '../src/client/modules/im/MembersDrawer.tsx'
import { Lightbox } from '../src/client/modules/im/Lightbox.tsx'
import { createChatSource } from '../src/client/modules/im/source.ts'
import { derivePushUrl, PUSH_FAILURE_LIMIT, PUSH_PROTOCOL, PUSH_PROBE_DELAY_MS, PUSH_RETRY_DELAY_MS,
  startPushWatcher } from '../src/client/modules/im/realtime.ts'
import type { PushSocket } from '../src/client/modules/im/realtime.ts'
import type { ChatSource } from '../src/client/modules/im/source.ts'
import { Thread } from '../src/client/modules/im/Thread.tsx'
import type { ChatFile, Person, Room } from '../src/client/modules/im/model.ts'

const member = 'b6acf4bb-4746-4a10-a120-e72560cb93c6'
const conv = '504af757-30c3-4619-98be-12675816ffff'
const item = { message_id: conv, conversation_id: member, sender_id: 12, sender_name: '员工',
  sender_avatar: '', seq: 1, content: '一条消息', recalled: false, created_at: '2026-12-01T01:00:00Z' }
const page = { membership_id: member, version: 1, next_seq: 1, reset: false, has_more: false, items: [item] }
afterEach(() => { vi.unstubAllGlobals(); localStorage.clear(); clearGroupAvatarCache() })

const room = (overrides: Partial<Room>): Room => ({
  id: member, kind: 'group', name: '研发中心', avatar: '', notice: '', owner_id: 1, admin: false,
  membership_id: member, latest_seq: 5, first_seq: 1, read_seq: 0, revision: 1, pinned: false,
  muted: false, count: 3, mentioned: false, unread: 0, preview: '最新消息', updated_at: '2026-12-31T06:00:00Z',
  ...overrides })

it('同一成员期内增量无重复，撤回清理旧消息，拒绝跨成员期或跳号', () => {
  const initial = mergePage(member, undefined, page)
  expect(mergePage(member, initial, { ...page, items: [] }).items).toEqual([item])
  expect(mergePage(member, initial, { ...page, reset: true, version: 2, items: [
    { ...item, recalled: true, content: '' },
  ] }).items[0]?.content).toBe('')
  expect(() => mergePage('other', initial, page)).toThrow()
  expect(() => mergePage(member, initial, { ...page, next_seq: 3, items: [{ ...item, seq: 3 }] })).toThrow()
})

const a = room({ membership_id: member, unread: 2, preview: '评审改期' })
const b = room({ membership_id: conv, kind: 'direct', name: '韩信', unread: 0, pinned: true, preview: '好的' })
const muted = room({ membership_id: conv, name: '供应链群', unread: 3, muted: true, kind: 'department' })

it('会话筛选按关键词裁剪，置顶单独成组', () => {
  const rooms = [a, b, muted]
  expect(filterRooms(rooms, '韩信')).toEqual([b])
  expect(filterRooms(rooms, '')).toEqual(rooms)
  expect(splitPinned(rooms).pinned).toEqual([b])
  expect(splitPinned(rooms).rest).toEqual([a, muted])
})

it('通讯录按部门聚合且保留出现顺序，可按姓名部门岗位检索', () => {
  const people: readonly Person[] = [
    { id: 30, name: '韩信', avatar: '', department: '试制测试组', position: '测试工程师', admin: false },
    { id: 31, name: '刘凯', avatar: '', department: '石家庄小试线', position: '工艺工程师', admin: false },
    { id: 35, name: '张和林', avatar: '', department: '石家庄小试线', position: '小试线经理', admin: false },
  ]
  expect(groupDirectory(people).map(group => group.department))
    .toEqual(['试制测试组', '石家庄小试线'])
  expect(groupDirectory(people)[1]!.people.map(person => person.name)).toEqual(['刘凯', '张和林'])
  expect(filterPeople(people, '测试').map(person => person.id)).toEqual([30])
  expect(filterPeople(people, '').length).toBe(3)
})

it('附件大小按 KB 与 MB 展示', () => {
  expect(formatSize(512)).toBe('1 KB')
  expect(formatSize(248 * 1024)).toBe('248 KB')
  expect(formatSize(3 * 1024 * 1024)).toBe('3.0 MB')
})

function stub(dataFor?: (url: string, method: string) => unknown) {
  localStorage.setItem('workbench-client-token', 'test')
  localStorage.setItem('yuanshu-active-tenant', '4')
  return vi.fn<typeof fetch>(async (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    const data = dataFor?.(url, init?.method ?? 'GET') ?? []
    return Response.json({ code: 200, data })
  })
}

it('同源代理带员工身份，切租户丢弃在途返回', async () => {
  const req = stub()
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

it('领票和长轮询都声明 DSH 并复用同一个安装标识', async () => {
  const req = stub(() => ({ changed: true, session_id: 'synthetic', ticket: 'short-lived' }))
  vi.stubGlobal('fetch', req)
  const signal = new AbortController().signal
  await createChatSource().wait(signal)
  await createChatSource().wait(signal)
  await createChatSource().ticket(signal)
  expect(req.mock.calls[2]?.[0]).toBe('/yuanshu-api/api/v1/im/ws-ticket')
  expect(req.mock.calls[2]?.[1]?.body).toBe(req.mock.calls[0]?.[1]?.body)
  const [path, options] = req.mock.calls[0]!
  expect(path).toBe('/yuanshu-api/api/v1/im/changes')
  expect(options?.method).toBe('POST')
  expect(options?.body).toBe(req.mock.calls[1]?.[1]?.body)
  expect(options?.body).toMatch(/^{"client_type":"dsh","device_id":"[0-9a-f-]{36}"}$/)
})

it('租户开关、通讯录、私聊与建群按契约路径和字段提交', async () => {
  const req = stub((url, method) => {
    if (url.endsWith('/im/settings') && method === 'PUT') return true
    if (url.endsWith('/im/direct') || url.endsWith('/im/groups')) return member
    if (url.endsWith('/actions')) return true
    return []
  })
  vi.stubGlobal('fetch', req)
  const source = createChatSource()
  const signal = new AbortController().signal
  await source.setChatEnabled(true, signal)
  expect(req.mock.calls[0]?.[0]).toBe('/yuanshu-api/api/v1/im/settings')
  expect(req.mock.calls[0]?.[1]?.method).toBe('PUT')
  expect(req.mock.calls[0]?.[1]?.body).toBe('{"enabled":true}')
  await source.openDirect(30, signal)
  expect(req.mock.calls[1]?.[0]).toBe('/yuanshu-api/api/v1/im/direct')
  expect(req.mock.calls[1]?.[1]?.body).toBe('{"receiver_id":30}')
  await source.createGroup('生产对齐', [30, 31], 'key', signal)
  expect(req.mock.calls[2]?.[0]).toBe('/yuanshu-api/api/v1/im/groups')
  expect(req.mock.calls[2]?.[1]?.body).toBe('{"name":"生产对齐","members":[30,31],"request_key":"key"}')
  await source.act(room({}), { action: 'mute', enabled: true }, signal)
  expect(req.mock.calls[3]?.[0]).toBe(`/yuanshu-api/api/v1/im/conversations/${member}/actions`)
  expect(req.mock.calls[3]?.[1]?.body).toBe('{"action":"mute","enabled":true}')
})

it('工作台首次挂载时不展示虚构消息', () => {
  expect(renderToString(createElement(ChatPanel))).toContain('正在加载会话')
})

it('列表栏宽度夹取在允许区间，分隔条可键盘调宽', async () => {
  expect(clampListWidth(0)).toBe(LIST_WIDTH_MIN)
  expect(clampListWidth(9999)).toBe(LIST_WIDTH_MAX)
  expect(clampListWidth(321.6)).toBe(322)
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  vi.stubGlobal('fetch', stub(url =>
    url.endsWith('/im/settings') ? { enabled: true, admin: true, user_id: 12 } : []))
  const host = document.createElement('div')
  document.body.appendChild(host)
  const root = createRoot(host)
  await act(async () => { root.render(createElement(ChatPanel)) })
  await act(async () => {})
  const divider = host.querySelector('div[role="separator"]')
  expect(divider).not.toBeNull()
  expect(host.innerHTML).toContain('width: 280px')
  await act(async () => {
    divider?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
  })
  expect(host.innerHTML).toContain('width: 296px')
  await act(async () => { root.unmount() })
  host.remove()
})

it('未启用租户聊天时管理员可见启用入口', () => {
  const html = renderToString(createElement(StatusPane, { variant: 'disabled', admin: true }))
  expect(html).toContain('聊天功能未开启')
  expect(html).toContain('启用本租户聊天')
})

it('会话列表展示未读徽标与免打扰标记，空结果不编造会话', () => {
  const html = renderToString(createElement(ConversationList, {
    rooms: [a, muted], keyword: '', selected: '', onKeyword: () => {},
    onSelect: () => {}, onCreate: () => {}, onAct: () => {}, onRead: () => {},
    onGroupMembers: () => Promise.resolve([]),
  }))
  expect(html).toContain('研发中心')
  expect(html).toContain('2')
  expect(html).toContain('免打扰')
  const empty = renderToString(createElement(ConversationList, {
    rooms: [], keyword: '', selected: '', onKeyword: () => {},
    onSelect: () => {}, onCreate: () => {}, onAct: () => {}, onRead: () => {},
    onGroupMembers: () => Promise.resolve([]),
  }))
  expect(empty).toContain('没有匹配的会话')
})

it('右键菜单项按会话状态生成：未读给标为已读，置顶与免打扰标签互换', () => {
  const normal = renderToString(createElement(RowMenu, {
    room: muted, x: 20, y: 30, onAct: () => {}, onRead: () => {}, onClose: () => {},
  }))
  expect(normal).toContain('标为已读')
  expect(normal).toContain('置顶该聊天')
  expect(normal).toContain('开启消息提醒')
  expect(normal).not.toContain('取消置顶')
  expect(normal).not.toContain('消息免打扰')
  const pinned = renderToString(createElement(RowMenu, {
    room: b, x: 20, y: 30, onAct: () => {}, onRead: () => {}, onClose: () => {},
  }))
  expect(pinned).toContain('取消置顶')
  expect(pinned).not.toContain('标为已读')
})

it('消息右键菜单按类型与归属出项：文本可复制，附件另存为，自己可撤回', () => {
  const text = { ...item, message_id: member, sender_id: 12, created_at: new Date().toISOString() }
  const mineHtml = renderToString(createElement(MessageMenu, { line: text, mine: true, x: 5, y: 6,
    onDownload: () => {}, onRecall: () => {}, onQuote: () => {}, onClose: () => {} }))
  expect(mineHtml).toContain('复制')
  expect(mineHtml).toContain('引用回复')
  expect(mineHtml).toContain('撤回')
  const expired = renderToString(createElement(MessageMenu, { line: text, mine: true, clockOffset: 301000, x: 5, y: 6,
    onDownload: () => {}, onRecall: () => {}, onQuote: () => {}, onClose: () => {} }))
  expect(expired).not.toContain('撤回')
  const file = { ...text, content: '', file_name: '图纸.pdf', file_size: 2048, category: 'document' as const }
  const otherHtml = renderToString(createElement(MessageMenu, { line: file, mine: false, x: 5, y: 6,
    onDownload: () => {}, onRecall: () => {}, onQuote: () => {}, onClose: () => {} }))
  expect(otherHtml).toContain('另存为')
  expect(otherHtml).not.toContain('复制')
  expect(otherHtml).not.toContain('撤回')
})

it('引用摘要附件给文件名、文本截断，气泡渲染服务端引用内容', () => {
  expect(quoteSummary({ file_name: '图纸.pdf', content: '' })).toBe('[文件] 图纸.pdf')
  expect(quoteSummary({ file_name: undefined, content: '长'.repeat(81) })).toHaveLength(81)
  const quoted = { ...item, reply_to_message_id: member, reply_content: '被引用的原话' }
  const html = renderToString(createElement(ThreadView, {
    room: a, state: { membership: member, version: 1, next: 1, items: [quoted] },
    failed: false, hasOlder: false, olderLoading: false, draft: '', sending: false,
    uploading: false, error: '', userId: 1, quote: undefined, onDraft: () => {},
    onSend: () => {}, onFile: () => {}, onDownload: () => {}, onRecall: () => {},
    onQuote: () => {}, onCancelQuote: () => {}, onOlder: () => {}, onRetry: () => {}, onError: () => {},
    atMenu: false, candidates: [], onAt: () => {}, onPickMention: () => {}, onCloseAt: () => {},
    onMedia: () => Promise.resolve(''), pending: [], onPending: () => {}, onRemovePending: () => {},
  }))
  expect(html).toContain('被引用的原话')
})

it('图片消息渲染缩略图占位，非图片附件仍是文件卡片', () => {
  const shot = { ...item, file_name: '截图 20261231-2348.png', file_size: 88914, category: 'image' as const }
  const html = renderToString(createElement(ThreadView, {
    room: a, state: { membership: member, version: 1, next: 1, items: [shot] },
    failed: false, hasOlder: false, olderLoading: false, draft: '', sending: false,
    uploading: false, error: '', userId: 1, quote: undefined, onDraft: () => {},
    onSend: () => {}, onFile: () => {}, onDownload: () => {}, onRecall: () => {},
    onQuote: () => {}, onCancelQuote: () => {}, onOlder: () => {}, onRetry: () => {}, onError: () => {},
    atMenu: false, candidates: [], onAt: () => {}, onPickMention: () => {}, onCloseAt: () => {},
    onMedia: () => Promise.resolve(''), pending: [], onPending: () => {}, onRemovePending: () => {},
  }))
  expect(html).toContain('图片加载中')
  const doc = { ...item, file_name: '图纸.pdf', file_size: 2048, category: 'document' as const }
  const fileHtml = renderToString(createElement(ThreadView, {
    room: a, state: { membership: member, version: 1, next: 1, items: [doc] },
    failed: false, hasOlder: false, olderLoading: false, draft: '', sending: false,
    uploading: false, error: '', userId: 1, quote: undefined, onDraft: () => {},
    onSend: () => {}, onFile: () => {}, onDownload: () => {}, onRecall: () => {},
    onQuote: () => {}, onCancelQuote: () => {}, onOlder: () => {}, onRetry: () => {}, onError: () => {},
    atMenu: false, candidates: [], onAt: () => {}, onPickMention: () => {}, onCloseAt: () => {},
    onMedia: () => Promise.resolve(''), pending: [], onPending: () => {}, onRemovePending: () => {},
  }))
  expect(fileHtml).toContain('图纸.pdf')
  expect(fileHtml).not.toContain('图片加载中')
})

it('输入 @ 后弹出成员选人浮层，按关键词过滤且不含自己', () => {
  const mate = { id: 30, name: '韩信', avatar: '', department: '试制测试组', position: '测试工程师', admin: false }
  const html = renderToString(createElement(ThreadView, {
    room: a, state: { membership: member, version: 1, next: 1, items: [] },
    failed: false, hasOlder: false, olderLoading: false, draft: '@韩', sending: false,
    uploading: false, error: '', userId: 1, quote: undefined, onDraft: () => {},
    onSend: () => {}, onFile: () => {}, onDownload: () => {}, onRecall: () => {},
    onQuote: () => {}, onCancelQuote: () => {}, onOlder: () => {}, onRetry: () => {}, onError: () => {},
    atMenu: true, candidates: [mate, { ...mate, name: '王芳' }], onAt: () => {},
    onPickMention: () => {}, onCloseAt: () => {}, onMedia: () => Promise.resolve(''), pending: [], onPending: () => {}, onRemovePending: () => {},
  }))
  expect(html).toContain('选择提醒的人')
  expect(html).toContain('韩信')
  expect(html).not.toContain('王芳')
})

it('群聊聚合头像最多九宫格，布局按人数取列，加载中回退群名首字', () => {
  const people = Array.from({ length: 12 }, (_, at) => ({
    id: at + 1, name: `成员${at + 1}`, avatar: '', department: '试制测试组', position: '工程师', admin: false,
  }))
  expect(groupLayout(people).tiles).toHaveLength(9)
  expect(groupLayout(people).cols).toBe(3)
  expect(groupLayout(people.slice(0, 4)).cols).toBe(2)
  expect(groupLayout(people.slice(0, 2)).cols).toBe(2)
  expect(groupLayout(people.slice(0, 1)).cols).toBe(1)
  expect(groupLayout(people.slice(0, 3)).cells).toEqual(['2 / 4', '1 / 3', '3 / 5'])
  expect(groupLayout(people.slice(0, 3)).cols).toBe(4)
  const groupRoom = room({ kind: 'group', name: '研发中心' })
  const html = renderToString(createElement(GroupAvatar, {
    room: groupRoom, load: () => Promise.resolve(people),
  }))
  expect(html).toContain('研')
  const tiles = groupLayout(people).tiles
  expect(tiles[0]?.name).toBe('成员1')
  expect(tiles[8]?.name).toBe('成员9')
})

it('粘贴/拖入的文件先进入待发送预览区（图片带缩略图），发送按钮在无草稿无附件时禁用', () => {
  const html = renderToString(createElement(ThreadView, {
    room: a, state: { membership: member, version: 1, next: 1, items: [] },
    failed: false, hasOlder: false, olderLoading: false, draft: '', sending: false,
    uploading: false, error: '', userId: 1, quote: undefined, onDraft: () => {},
    onSend: () => {}, onFile: () => {}, onDownload: () => {}, onRecall: () => {},
    onQuote: () => {}, onCancelQuote: () => {}, onOlder: () => {}, onRetry: () => {}, onError: () => {},
    atMenu: false, candidates: [], onAt: () => {}, onPickMention: () => {}, onCloseAt: () => {},
    onMedia: () => Promise.resolve(''),
    pending: [new File(['x'], '设计图.png', { type: 'image/png' }), new File(['y'], '清单.xlsx', { type: 'application/vnd.ms-excel' })],
    onPending: () => {}, onRemovePending: () => {},
  }))
  expect(html).toContain('待发送附件')
  expect(html).toContain('设计图.png')
  expect(html).toContain('清单.xlsx')
  expect(html).toContain('移除 设计图.png')
  expect(html).not.toContain('disabled=""')
  const idle = renderToString(createElement(ThreadView, {
    room: a, state: { membership: member, version: 1, next: 1, items: [] },
    failed: false, hasOlder: false, olderLoading: false, draft: '', sending: false,
    uploading: false, error: '', userId: 1, quote: undefined, onDraft: () => {},
    onSend: () => {}, onFile: () => {}, onDownload: () => {}, onRecall: () => {},
    onQuote: () => {}, onCancelQuote: () => {}, onOlder: () => {}, onRetry: () => {}, onError: () => {},
    atMenu: false, candidates: [], onAt: () => {}, onPickMention: () => {}, onCloseAt: () => {},
    onMedia: () => Promise.resolve(''), pending: [], onPending: () => {}, onRemovePending: () => {},
  }))
  expect(idle).toContain('disabled')
})

it('输入工具条提供表情、文件、截图与语音四个微信式入口（表情包入口已按微信收藏语义移除）', () => {
  const html = renderToString(createElement(ComposerTools, {
    draft: '', uploading: false, onDraft: () => {},
    onFile: () => {}, onError: () => {},
  }))
  expect(html).toContain('aria-label="表情"')
  expect(html).not.toContain('aria-label="表情包"')
  expect(html).toContain('aria-label="发送文件"')
  expect(html).toContain('aria-label="截图"')
  expect(html).toContain('aria-label="语音输入"')
})

it('语音消息渲染微信式语音气泡并解析时长，不再展示为文件卡片', () => {
  const voice = { ...item, content: '', file_name: '语音消息 5s 20270101-100649.webm', file_size: 46234, category: 'video' as const }
  const html = renderToString(createElement(ThreadView, {
    room: a, state: { membership: member, version: 1, next: 1, items: [voice] },
    failed: false, hasOlder: false, olderLoading: false, draft: '', sending: false,
    uploading: false, error: '', userId: 1, quote: undefined, onDraft: () => {},
    onSend: () => {}, onFile: () => {}, onDownload: () => {}, onRecall: () => {},
    onQuote: () => {}, onCancelQuote: () => {}, onOlder: () => {}, onRetry: () => {}, onError: () => {},
    atMenu: false, candidates: [], onAt: () => {}, onPickMention: () => {}, onCloseAt: () => {},
    onMedia: () => Promise.resolve(''), pending: [], onPending: () => {}, onRemovePending: () => {},
  }))
  expect(html).toContain('播放语音 5″')
  expect(html).not.toContain('语音消息 5s')
  const named = { ...voice, file_name: '会议录音.mp3', category: 'audio' as const }
  const audioHtml = renderToString(createElement(ThreadView, {
    room: a, state: { membership: member, version: 1, next: 1, items: [named] },
    failed: false, hasOlder: false, olderLoading: false, draft: '', sending: false,
    uploading: false, error: '', userId: 1, quote: undefined, onDraft: () => {},
    onSend: () => {}, onFile: () => {}, onDownload: () => {}, onRecall: () => {},
    onQuote: () => {}, onCancelQuote: () => {}, onOlder: () => {}, onRetry: () => {}, onError: () => {},
    atMenu: false, candidates: [], onAt: () => {}, onPickMention: () => {}, onCloseAt: () => {},
    onMedia: () => Promise.resolve(''), pending: [], onPending: () => {}, onRemovePending: () => {},
  }))
  expect(audioHtml).toContain('播放语音')
})

it('私聊气泡不显示人名，群聊保留', () => {
  const directRoom = room({ kind: 'direct', name: '韩信' })
  const html = renderToString(createElement(ThreadView, {
    room: directRoom, state: { membership: member, version: 1, next: 1, items: [item] },
    failed: false, hasOlder: false, olderLoading: false, draft: '', sending: false,
    uploading: false, error: '', userId: 99, quote: undefined, onDraft: () => {},
    onSend: () => {}, onFile: () => {}, onDownload: () => {}, onRecall: () => {},
    onQuote: () => {}, onCancelQuote: () => {}, onOlder: () => {}, onRetry: () => {}, onError: () => {},
    atMenu: false, candidates: [], onAt: () => {}, onPickMention: () => {}, onCloseAt: () => {},
    onMedia: () => Promise.resolve(''), pending: [], onPending: () => {}, onRemovePending: () => {},
  }))
  expect(html).not.toContain('员工')
  expect(html).not.toContain('msgMeta')
  const groupHtml = renderToString(createElement(ThreadView, {
    room: a, state: { membership: member, version: 1, next: 1, items: [item] },
    failed: false, hasOlder: false, olderLoading: false, draft: '', sending: false,
    uploading: false, error: '', userId: 99, quote: undefined, onDraft: () => {},
    onSend: () => {}, onFile: () => {}, onDownload: () => {}, onRecall: () => {},
    onQuote: () => {}, onCancelQuote: () => {}, onOlder: () => {}, onRetry: () => {}, onError: () => {},
    atMenu: false, candidates: [], onAt: () => {}, onPickMention: () => {}, onCloseAt: () => {},
    onMedia: () => Promise.resolve(''), pending: [], onPending: () => {}, onRemovePending: () => {},
  }))
  expect(groupHtml).toContain('员工')
})

it('通讯录页签按部门展示联系人并提示加载失败，资料卡可发起私聊', () => {
  const person: Person = { id: 30, name: '韩信', avatar: '', department: '试制测试组', position: '测试工程师', admin: true }
  const pane = renderToString(createElement(ContactsPane, { directory: [person], keyword: '', loading: false,
    onKeyword: () => {}, onSelect: () => {}, onRetry: () => {} }))
  expect(pane).toContain('韩信')
  expect(pane).toContain('试制测试组')
  const broken = renderToString(createElement(ContactsPane, { directory: [], keyword: '', loading: false,
    onKeyword: () => {}, onSelect: () => {}, onRetry: () => {} }))
  expect(broken).toContain('通讯录暂不可用')
  const card = renderToString(createElement(ContactCard, { person, onMessage: () => {} }))
  expect(card).toContain('管理员')
  expect(card).toContain('发消息')
})

const chatFile: ChatFile = {
  message_id: member, conversation_id: member, seq: 3, sender_id: 12, sender_name: '员工',
  sender_avatar: '', created_at: '2026-12-01T01:00:00Z', content: '', recalled: false,
  category: 'document', file_name: '图纸.pdf', file_size: 2048, media_type: 'application/pdf',
}

it('文件页签按契约拼查询串，游标到 0 视为没有更多', async () => {
  const req = stub((url) => {
    // 第三次调用（无任何查询串）模拟服务端游标归零，表示已到会话开头。
    if (url.includes('/files?')) return { items: [chatFile], next_before_seq: 1 }
    if (url.includes('/files')) return { items: [], next_before_seq: null }
    return []
  })
  vi.stubGlobal('fetch', req)
  const source = createChatSource()
  const signal = new AbortController().signal
  const target = room({})
  const first = await source.files(target, { q: '图纸', category: 'document' }, signal)
  expect(req.mock.calls[0]?.[0])
    .toBe(`/yuanshu-api/api/v1/im/conversations/${member}/files?q=%E5%9B%BE%E7%BA%B8&category=document`)
  expect(first.items[0]?.file_name).toBe('图纸.pdf')
  expect(first.next).toBe(1)
  const cursor = first.next
  if (cursor === undefined) throw new Error('应返回下一页游标')
  const second = await source.files(target, { before: cursor }, signal)
  expect(req.mock.calls[1]?.[0]).toBe(`/yuanshu-api/api/v1/im/conversations/${member}/files?before_seq=1`)
  expect(second.items).toHaveLength(1)
  const end = await source.files(target, {}, signal)
  expect(req.mock.calls[2]?.[0]).toBe(`/yuanshu-api/api/v1/im/conversations/${member}/files`)
  expect(end.next).toBeUndefined()
})

it('聊天文件抽屉渲染页签与搜索，加载态不编造文件', () => {
  const html = renderToString(createElement(FilesDrawer, {
    room: a, source: createChatSource(), onDownload: () => {}, onMedia: () => Promise.resolve(''),
    onClose: () => {},
  }))
  expect(html).toContain('聊天文件')
  expect(html).toContain('正在加载文件')
  expect(html).toContain('图片')
  expect(html).toContain('压缩包')
  expect(html).toContain('搜索文件名')
  expect(html).not.toContain('图纸.pdf')
})

it('群管理动作按契约字段提交：改名用 value、邀请用 members、转让与管理员用 user_id', async () => {
  const req = stub(() => true)
  vi.stubGlobal('fetch', req)
  const signal = new AbortController().signal
  const source = createChatSource()
  await source.act(room({}), { action: 'name', value: '新群名' }, signal)
  expect(req.mock.calls[0]?.[1]?.body).toBe('{"action":"name","value":"新群名"}')
  await source.act(room({}), { action: 'notice', value: '新公告' }, signal)
  expect(req.mock.calls[1]?.[1]?.body).toBe('{"action":"notice","value":"新公告"}')
  await source.act(room({}), { action: 'add_member', members: [30, 31] }, signal)
  expect(req.mock.calls[2]?.[1]?.body).toBe('{"action":"add_member","members":[30,31]}')
  await source.act(room({}), { action: 'transfer', user_id: 30 }, signal)
  expect(req.mock.calls[3]?.[1]?.body).toBe('{"action":"transfer","user_id":30}')
  await source.act(room({}), { action: 'admin', user_id: 30, enabled: true }, signal)
  expect(req.mock.calls[4]?.[1]?.body).toBe('{"action":"admin","user_id":30,"enabled":true}')
  await source.act(room({}), { action: 'remove_member', user_id: 33 }, signal)
  expect(req.mock.calls[5]?.[1]?.body).toBe('{"action":"remove_member","user_id":33}')
  await source.act(room({}), { action: 'dissolve' }, signal)
  expect(req.mock.calls[6]?.[1]?.body).toBe('{"action":"dissolve"}')
})

it('成员抽屉按身份出面板：群主可改名公告与解散，非群主只有退出', () => {
  const groupRoom = room({ owner_id: 12 })
  const owner = renderToString(createElement(MembersDrawer, {
    room: groupRoom, members: [{ id: 12, name: '员工', avatar: '', department: '研发', position: '', admin: false }],
    loading: false, userId: 12, directory: [], onClose: () => {}, onAct: () => {},
  }))
  expect(owner).toContain('群名称')
  expect(owner).toContain('保存群名')
  expect(owner).toContain('解散群聊')
  expect(owner).toContain('群主')
  expect(owner).not.toContain('退出群聊')
  const guest = renderToString(createElement(MembersDrawer, {
    room: groupRoom, members: [], loading: false, userId: 99, directory: [], onClose: () => {}, onAct: () => {},
  }))
  expect(guest).not.toContain('保存群名')
  expect(guest).not.toContain('解散群聊')
  expect(guest).toContain('退出群聊')
  const department = renderToString(createElement(MembersDrawer, {
    room: room({ kind: 'department', owner_id: 0 }), members: [], loading: false, userId: 12,
    directory: [], onClose: () => {}, onAct: () => {},
  }))
  expect(department).not.toContain('保存群名')
  expect(department).not.toContain('解散群聊')
  expect(department).not.toContain('退出群聊')
})

it('灯箱右键弹出图片操作菜单，按 Esc 退出详情', async () => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  const host = document.createElement('div')
  document.body.appendChild(host)
  const root = createRoot(host)
  let closed = 0
  await act(async () => {
    root.render(createElement(Lightbox, {
      title: '图纸.png', url: 'blob:demo', onDownload: () => {}, onClose: () => { closed += 1 },
    }))
  })
  expect(host.textContent).toContain('图纸.png')
  expect(host.textContent).not.toContain('复制图片')
  const img = host.querySelector('img')
  expect(img).not.toBeNull()
  await act(async () => {
    img?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 10, clientY: 12 }))
  })
  expect(host.textContent).toContain('复制图片')
  expect(host.textContent).toContain('另存为')
  expect(host.textContent).toContain('关闭')
  await act(async () => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
  })
  expect(closed).toBe(1)
  await act(async () => { root.unmount() })
  host.remove()
})

it('图片缩放以锚点为中心并夹取范围，旋转同步平移方向', () => {
  const zoomed = zoomImageAt(IMAGE_VIEW_FIT, 2, 100, 50)
  expect(zoomed).toEqual({ scale: 2, x: -100, y: -50, rotation: 0 })
  expect(zoomImageAt(zoomed, 4, 100, 50)).toEqual({ scale: 4, x: -300, y: -150, rotation: 0 })
  expect(zoomImageAt(IMAGE_VIEW_FIT, 100, 0, 0).scale).toBe(IMAGE_ZOOM_MAX)
  expect(zoomImageAt(IMAGE_VIEW_FIT, 0.01, 0, 0).scale).toBe(IMAGE_ZOOM_MIN)
  expect(rotateImageView({ scale: 1, x: 10, y: 20, rotation: 0 }, 1))
    .toEqual({ scale: 1, x: -20, y: 10, rotation: 90 })
  expect(rotateImageView({ scale: 1, x: 10, y: 20, rotation: 90 }, -1))
    .toEqual({ scale: 1, x: 20, y: -10, rotation: 0 })
})

it('灯箱工具栏支持放大缩小、旋转和重置，键盘快捷键同步生效', async () => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  const host = document.createElement('div')
  document.body.appendChild(host)
  const root = createRoot(host)
  await act(async () => {
    root.render(createElement(Lightbox, {
      title: '图纸.png', url: 'blob:demo', onDownload: () => {}, onClose: () => {},
    }))
  })
  const button = (label: string) => host.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)
  const img = () => host.querySelector('img')
  expect(host.textContent).toContain('100%')
  await act(async () => { button('放大')?.click() })
  expect(host.textContent).toContain('125%')
  await act(async () => { window.dispatchEvent(new KeyboardEvent('keydown', { key: '-' })) })
  expect(host.textContent).toContain('100%')
  await act(async () => { button('顺时针旋转')?.click() })
  expect(img()?.style.transform).toContain('rotate(90deg)')
  await act(async () => { button('放大')?.click() })
  await act(async () => { button('恢复适应窗口')?.click() })
  expect(img()?.style.transform).toContain('scale(1)')
  expect(img()?.style.transform).toContain('rotate(90deg)')
  expect(button('原始大小')).not.toBeNull()
  await act(async () => { root.unmount() })
  host.remove()
})

it('文件消息渲染微信式卡片：文件名、大小、类型徽章且整卡可下载', () => {
  const doc = { ...item, content: '', file_name: '航宇智造总体建设方案.pdf', file_size: 2621440, category: 'document' as const }
  const html = renderToString(createElement(ThreadView, {
    room: a, state: { membership: member, version: 1, next: 1, items: [doc] },
    failed: false, hasOlder: false, olderLoading: false, draft: '', sending: false,
    uploading: false, error: '', userId: 1, quote: undefined, onDraft: () => {},
    onSend: () => {}, onFile: () => {}, onDownload: () => {}, onRecall: () => {},
    onQuote: () => {}, onCancelQuote: () => {}, onOlder: () => {}, onRetry: () => {}, onError: () => {},
    atMenu: false, candidates: [], onAt: () => {}, onPickMention: () => {}, onCloseAt: () => {},
    onMedia: () => Promise.resolve(''), pending: [], onPending: () => {}, onRemovePending: () => {},
  }))
  expect(html).toContain('航宇智造总体建设方案.pdf')
  expect(html).toContain('2.5 MB')
  expect(html).toContain('>PDF<')
  expect(html).toContain('下载 航宇智造总体建设方案.pdf')
  expect(html).not.toContain('点击下载</small>')
})

it('微信式时间分隔：首条与间隔 5 分钟以上显示，文案按今天/昨天/日期分级', () => {
  const now = new Date('2027-01-02T07:00:00Z') // 北京时间 1 月 2 日 15:00
  expect(needsDivider(undefined, '2027-01-02T06:59:00Z')).toBe(true)
  expect(needsDivider('2027-01-02T07:00:00Z', '2027-01-02T07:04:00Z')).toBe(false)
  expect(needsDivider('2027-01-02T07:00:00Z', '2027-01-02T07:05:00Z')).toBe(true)
  expect(needsDivider('2027-01-01T15:58:00Z', '2027-01-01T16:01:00Z')).toBe(true)
  expect(formatDivider('2027-01-02T07:00:00Z', now)).toBe('15:00')
  expect(formatDivider('2027-01-01T07:00:00Z', now)).toBe('昨天 15:00')
  expect(formatDivider('2026-12-25T07:00:00Z', now)).toBe('2026年12月25日 15:00')
  expect(formatDivider('2027-01-02T06:59:00Z', now)).toBe('14:59')
})

it('消息流按时间间隔插入时间条：间隔 10 分钟显示，2 分钟不重复显示', () => {
  const first = { ...item, message_id: 'm1', seq: 1, created_at: '2026-12-01T01:00:00Z' }
  const second = { ...item, message_id: 'm2', seq: 2, content: '第二条', created_at: '2026-12-01T01:10:00Z' }
  const close = { ...item, message_id: 'm3', seq: 3, content: '第三条', created_at: '2026-12-01T01:12:00Z' }
  const html = renderToString(createElement(ThreadView, {
    room: a, state: { membership: member, version: 1, next: 3, items: [first, second, close] },
    failed: false, hasOlder: false, olderLoading: false, draft: '', sending: false,
    uploading: false, error: '', userId: 1, quote: undefined, onDraft: () => {},
    onSend: () => {}, onFile: () => {}, onDownload: () => {}, onRecall: () => {},
    onQuote: () => {}, onCancelQuote: () => {}, onOlder: () => {}, onRetry: () => {}, onError: () => {},
    atMenu: false, candidates: [], onAt: () => {}, onPickMention: () => {}, onCloseAt: () => {},
    onMedia: () => Promise.resolve(''), pending: [], onPending: () => {}, onRemovePending: () => {},
  }))
  expect(html).toContain('2026年12月1日 09:00')
  expect(html).toContain('2026年12月1日 09:10')
  expect(html).not.toContain('>2026年12月1日 09:12<')
})

it('时间条默认按微信简写展示，点击切换完整年月日时分', async () => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  const host = document.createElement('div')
  document.body.appendChild(host)
  const root = createRoot(host)
  const stamp = new Date(Date.now() - 10 * 60 * 1000).toISOString()
  await act(async () => { root.render(createElement(TimeDivider, { stamp })) })
  const brief = formatDivider(stamp)
  const full = `${formatDay(stamp)} ${formatClock(stamp)}`
  expect(host.textContent).toBe(brief)
  expect(brief).not.toBe(full)
  const btn = host.querySelector('button')
  expect(btn).not.toBeNull()
  await act(async () => { btn?.click() })
  expect(host.textContent).toBe(full)
  expect(host.textContent).toContain('年')
  await act(async () => { btn?.click() })
  expect(host.textContent).toBe(brief)
  await act(async () => { root.unmount() })
  host.remove()
})

it('下载策略按平台能力与聊天文件夹配置分流', () => {
  expect(downloadStrategy(false, '/tmp/chat')).toEqual({ kind: 'browser' })
  expect(downloadStrategy(true, '')).toEqual({ kind: 'native' })
  expect(downloadStrategy(true, '  ')).toEqual({ kind: 'native' })
  expect(downloadStrategy(true, ' /tmp/chat ')).toEqual({ kind: 'native', directory: '/tmp/chat' })
})

it('聊天文件夹配置持久化在 localStorage，空串清除', () => {
  window.localStorage.clear()
  expect(loadChatFolder()).toBe('')
  saveChatFolder('/Users/jason/Documents/聊天文件')
  expect(loadChatFolder()).toBe('/Users/jason/Documents/聊天文件')
  saveChatFolder('')
  expect(loadChatFolder()).toBe('')
  expect(window.localStorage.getItem('yuanshu-im-chat-folder')).toBeNull()
})

it('原生文件能力鸭子类型探测：缺 save 或 canSaveAs 都不算桌面端', () => {
  expect(nativeFiles(undefined)).toBeUndefined()
  expect(nativeFiles('x')).toBeUndefined()
  expect(nativeFiles({ save: () => Promise.resolve({ status: 'cancelled' }) })).toBeUndefined()
  const capable = nativeFiles({ save: () => Promise.resolve({ status: 'cancelled' }), canSaveAs: true })
  expect(capable?.canSaveAs).toBe(true)
})

it('聊天文件登记库在无 IndexedDB 环境静默降级，不阻塞下载链路', async () => {
  await expect(recordSavedFile({ message_id: 'm1', room_id: conv, file_name: 'a.pdf', path: '/tmp/a.pdf', saved_at: 1 })).resolves.toBeUndefined()
  await expect(savedFilePath('m1')).resolves.toBeUndefined()
  await expect(listSavedFiles(conv)).resolves.toEqual([])
})

it('聊天设置弹窗渲染文件夹输入与机制说明', async () => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  const host = document.createElement('div')
  document.body.appendChild(host)
  const root = createRoot(host)
  await act(async () => { root.render(createElement(ImSettings, { open: true, folder: '/tmp/chat',
    onFolder: () => {}, onClose: () => {} })) })
  const text = document.body.textContent ?? ''
  expect(text).toContain('聊天文件夹')
  expect(text).toContain('本地数据库只记录文件的保存路径')
  const input = document.body.querySelector('input[type="text"]') as HTMLInputElement
  expect(input.value).toBe('/tmp/chat')
  await act(async () => { root.unmount() })
  host.remove()
})

it('聊天设置弹窗支持原生选目录：选中回填配置，取消不动', async () => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  const host = document.createElement('div')
  document.body.appendChild(host)
  const root = createRoot(host)
  let onFolder = ''
  const picks = ['/Users/jason/聊天文件', null]
  const pickDirectory = () => Promise.resolve(picks.shift() ?? null)
  await act(async () => { root.render(createElement(ImSettings, { open: true, folder: '',
    onFolder: (value) => { onFolder = value }, pickDirectory, onClose: () => {} })) })
  const button = [...document.body.querySelectorAll('button')]
    .find(node => node.textContent === '选择文件夹')
  expect(button).toBeDefined()
  await act(async () => { button?.click() })
  const input = document.body.querySelector('input[type="text"]') as HTMLInputElement
  expect(input.value).toBe('/Users/jason/聊天文件')
  expect(onFolder).toBe('/Users/jason/聊天文件')
  await act(async () => { button?.click() })
  expect(input.value).toBe('/Users/jason/聊天文件')
  await act(async () => { root.unmount() })
  host.remove()
})

it('消息流滚动容器接线到线程层：进会话时能滚到最新消息', async () => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  const host = document.createElement('div')
  document.body.appendChild(host)
  const root = createRoot(host)
  const historyRef = { current: null } as import('react').RefObject<HTMLDivElement | null>
  const fixtureRoom = room({ kind: 'group', name: '测试群' })
  const state = { membership: member, version: 1, next: 2, items: [item] }
  await act(async () => { root.render(createElement(ThreadView, {
    room: fixtureRoom, state, failed: false, hasOlder: false, olderLoading: false, draft: '', sending: false,
    uploading: false, error: '', userId: 12, quote: undefined, onDraft: () => {}, onSend: () => {},
    onFile: () => {}, pending: [], onPending: () => {}, onRemovePending: () => {}, onError: () => {},
    onDownload: () => {}, onRecall: () => {}, onQuote: () => {}, onCancelQuote: () => {},
    onOlder: () => {}, onRetry: () => {}, atMenu: false, candidates: [], onAt: () => {},
    onPickMention: () => {}, onCloseAt: () => {}, onMedia: () => Promise.resolve('blob:x'),
    historyRef, onHistoryScroll: () => {},
  })) })
  expect(historyRef.current).not.toBeNull()
  expect(historyRef.current?.textContent).toContain('一条消息')
  await act(async () => { root.unmount() })
  host.remove()
})

it('消息加载失败后自动退避重试并恢复渲染，不再只依赖手动重试', async () => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  vi.useFakeTimers()
  try {
    let calls = 0
    const state = { membership: member, version: 1, next: 1, items: [item] }
    // 首次 sync 模拟后端瞬时拒连，随后恢复；read 由已读推进触发，一并给安全桩。
    const flaky = {
      sync: async () => {
        calls += 1
        if (calls === 1) throw new Error('ECONNREFUSED')
        return state
      },
      read: async () => true,
      members: async () => [],
      directory: async () => [],
    } as unknown as ChatSource
    const host = document.createElement('div')
    document.body.appendChild(host)
    const root = createRoot(host)
    await act(async () => { root.render(createElement(Thread, {
      room: room({ kind: 'direct', name: '韩信', membership_id: conv }),
      source: flaky, userId: 12, onChanged: () => {},
    })) })
    expect(host.textContent).toContain('加载失败')
    await act(async () => { vi.advanceTimersByTime(3000) })
    expect(calls).toBe(2)
    expect(host.textContent).toContain('一条消息')
    await act(async () => { root.unmount() })
    host.remove()
  } finally { vi.useRealTimers() }
})

it('本地快照封顶保留最新尾部，水位原样带回', () => {
  const lines = Array.from({ length: 600 }, (_, i) => ({ ...item, seq: i + 1 }))
  const capped = capCachedItems(lines)
  expect(capped.length).toBe(500)
  expect(capped[0]?.seq).toBe(101)
  expect(capped[499]?.seq).toBe(600)
  expect(capCachedItems([item])).toEqual([item])
})

it('消息快照缓存与账号守卫在无 IndexedDB 环境静默降级，不阻塞加载链路', async () => {
  await expect(loadCachedState(conv)).resolves.toBeUndefined()
  await expect(saveCachedState(conv, { membership: conv, version: 1, next: 1, items: [item] })).resolves.toBeUndefined()
  await expect(clearMessageCache()).resolves.toBeUndefined()
  await expect(ensureCacheOwner(12)).resolves.toBeUndefined()
})

/** 推送连接假体：记录构造参数，手工触发事件模拟服务端推送与断线。 */
class FakeSocket implements PushSocket {
  static all: FakeSocket[] = []
  private readonly listeners = new Map<string, Array<() => void>>()
  constructor(readonly url: string, readonly protocols: readonly string[]) { FakeSocket.all.push(this) }
  addEventListener(type: 'open' | 'message' | 'close' | 'error', listener: () => void): void {
    const list = this.listeners.get(type) ?? []
    list.push(listener)
    this.listeners.set(type, list)
  }
  emit(type: 'open' | 'message' | 'close' | 'error'): void {
    for (const listener of this.listeners.get(type) ?? []) listener()
  }
  close(): void { /* 假体无传输层，事件由用例手工触发 */ }
}

it('推送地址按页面源推导：同源走宿主隧道路径，桌面端按宿主固定端口回落', () => {
  expect(derivePushUrl({ protocol: 'http:', host: '127.0.0.1:3080' }))
    .toBe('ws://127.0.0.1:3080/yuanshu-api/api/v1/ws/im')
  expect(derivePushUrl({ protocol: 'https:', host: 'dsh.example.cn' }))
    .toBe('wss://dsh.example.cn/yuanshu-api/api/v1/ws/im')
  expect(derivePushUrl({ protocol: 'dsh-app:', host: '' }))
    .toBe('ws://127.0.0.1:3080/yuanshu-api/api/v1/ws/im')
})

it('推送监听现签票据随子协议握手，推送帧触发刷新，断线换新票据快速重连', async () => {
  vi.useFakeTimers()
  try {
    FakeSocket.all = []
    let tickets = 0
    const change = vi.fn()
    const down = vi.fn()
    const up = vi.fn()
    const life = new AbortController()
    const stop = startPushWatcher({
      signal: life.signal,
      ticket: async () => ({ ticket: 't' + String(++tickets) }),
      url: 'ws://127.0.0.1:3080/yuanshu-api/api/v1/ws/im',
      open: (url, protocols) => new FakeSocket(url, protocols),
      onChange: change, onDown: down, onUp: up,
    })
    await vi.advanceTimersByTimeAsync(0)
    expect(FakeSocket.all[0]?.protocols).toEqual([PUSH_PROTOCOL, 't1'])
    FakeSocket.all[0]?.emit('message')
    expect(change).toHaveBeenCalledOnce()
    FakeSocket.all[0]?.emit('close')
    await vi.advanceTimersByTimeAsync(PUSH_RETRY_DELAY_MS)
    expect(FakeSocket.all[1]?.protocols).toEqual([PUSH_PROTOCOL, 't2'])
    FakeSocket.all[1]?.emit('open')
    expect(change).toHaveBeenCalledTimes(2)
    expect(down).not.toHaveBeenCalled()
    expect(up).not.toHaveBeenCalled()
    stop()
  } finally { vi.useRealTimers() }
})

it('连续握手失败达到阈值后降级长轮询一次，恢复后自动切回', async () => {
  vi.useFakeTimers()
  try {
    FakeSocket.all = []
    const down = vi.fn()
    const up = vi.fn()
    const life = new AbortController()
    const stop = startPushWatcher({
      signal: life.signal,
      ticket: async () => ({ ticket: 'tk' }),
      url: 'ws://x', open: (url, protocols) => new FakeSocket(url, protocols),
      onChange: () => {}, onDown: down, onUp: up,
    })
    await vi.advanceTimersByTimeAsync(0)
    for (let round = 0; round < PUSH_FAILURE_LIMIT; round++) {
      FakeSocket.all.at(-1)?.emit('error')
      if (round < PUSH_FAILURE_LIMIT - 1) await vi.advanceTimersByTimeAsync(PUSH_RETRY_DELAY_MS)
    }
    expect(down).toHaveBeenCalledOnce()
    await vi.advanceTimersByTimeAsync(PUSH_PROBE_DELAY_MS)
    expect(FakeSocket.all.length).toBe(PUSH_FAILURE_LIMIT + 1)
    FakeSocket.all.at(-1)?.emit('open')
    expect(up).toHaveBeenCalledOnce()
    stop()
  } finally { vi.useRealTimers() }
})

it('签票持续失败同样降级，停止与中止后不再发起任何握手', async () => {
  vi.useFakeTimers()
  try {
    FakeSocket.all = []
    const down = vi.fn()
    const life = new AbortController()
    const stop = startPushWatcher({
      signal: life.signal,
      ticket: async () => { throw new Error('backend down') },
      url: 'ws://x', open: (url, protocols) => new FakeSocket(url, protocols),
      onChange: () => {}, onDown: down, onUp: () => {},
    })
    await vi.advanceTimersByTimeAsync(PUSH_PROBE_DELAY_MS * PUSH_FAILURE_LIMIT)
    expect(down).toHaveBeenCalledOnce()
    expect(FakeSocket.all.length).toBe(0)
    stop()
    life.abort()
    await vi.advanceTimersByTimeAsync(PUSH_PROBE_DELAY_MS)
    expect(FakeSocket.all.length).toBe(0)
  } finally { vi.useRealTimers() }
})

it('头像组件：有地址显示图片，无地址或非法地址回退首字', () => {
  const withSrc = renderToString(createElement(Avatar, { name: '张博', src: 'https://img.example.cn/a.png' }))
  expect(withSrc).toContain('<img')
  expect(withSrc).toContain('https://img.example.cn/a.png')
  expect(withSrc).not.toContain('张')
  const empty = renderToString(createElement(Avatar, { name: '张博', src: '' }))
  expect(empty).not.toContain('<img')
  expect(empty).toContain('张')
  const bad = renderToString(createElement(Avatar, { name: '张博', src: 'javascript:alert(1)' }))
  expect(bad).not.toContain('<img')
  expect(bad).toContain('张')
  expect(renderToString(createElement(Avatar, { name: '  ' }))).toContain('？')
})

it('头像图片加载失败后回退首字', async () => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  const host = document.createElement('div')
  document.body.appendChild(host)
  const root = createRoot(host)
  await act(async () => {
    root.render(createElement(Avatar, { name: '张博', src: 'https://img.example.cn/broken.png' }))
  })
  const img = host.querySelector('img')
  expect(img).not.toBeNull()
  await act(async () => {
    img?.dispatchEvent(new Event('error'))
  })
  expect(host.querySelector('img')).toBeNull()
  expect(host.textContent).toContain('张')
  await act(async () => { root.unmount() })
  host.remove()
})

it('媒体序列提取当前会话的图片与视频，排除语音与已撤回消息', () => {
  const img = { ...item, message_id: 'a0000000-0000-4000-8000-000000000001', category: 'image' as const,
    file_name: '图.png', content: '' }
  const vid = { ...item, message_id: 'a0000000-0000-4000-8000-000000000002', seq: 2, category: 'video' as const,
    file_name: '演示.mp4', content: '' }
  const voice = { ...item, message_id: 'a0000000-0000-4000-8000-000000000003', seq: 3, category: 'video' as const,
    file_name: '语音消息 5s 时间.webm', content: '' }
  const recalled = { ...item, message_id: 'a0000000-0000-4000-8000-000000000004', seq: 4, category: 'image' as const,
    file_name: '撤回.png', content: '', recalled: true }
  const doc = { ...item, message_id: 'a0000000-0000-4000-8000-000000000005', seq: 5, category: 'document' as const,
    file_name: '方案.pdf', content: '' }
  const list = mediaItems([img, vid, voice, recalled, doc])
  expect(list.map(entry => entry.kind)).toEqual(['image', 'video'])
  expect(list[0]?.line.file_name).toBe('图.png')
  expect(list[1]?.line.file_name).toBe('演示.mp4')
  expect(isVoice(voice)).toBe(true)
  expect(mediaItems([])).toEqual([])
})

it('视频识别兼容后台类别缺失或归类不准，按扩展名与 MIME 仍进入媒体序列', () => {
  const mislabeled = { ...item, message_id: 'a0000000-0000-4000-8000-000000000021', seq: 2,
    category: 'other' as const, file_name: '现场录像.mp4', content: '' }
  const mimeOnly = { ...item, message_id: 'a0000000-0000-4000-8000-000000000022', seq: 3,
    category: 'document' as const, file_name: '片段.bin', media_type: 'video/quicktime', content: '' }
  const photo = { ...item, message_id: 'a0000000-0000-4000-8000-000000000023', seq: 4,
    category: 'other' as const, file_name: '照片.JPG', content: '' }
  const voice = { ...item, message_id: 'a0000000-0000-4000-8000-000000000024', seq: 5,
    category: 'audio' as const, file_name: '语音消息 3s 时间.webm', content: '' }
  expect(isVideoLine(mislabeled)).toBe(true)
  expect(isVideoLine(mimeOnly)).toBe(true)
  expect(isVideoLine(voice)).toBe(false)
  expect(isImageLine(photo)).toBe(true)
  expect(isVideoLine(photo)).toBe(false)
  const list = mediaItems([mislabeled, mimeOnly, photo, voice])
  expect(list.map(entry => [entry.line.file_name, entry.kind])).toEqual([
    ['现场录像.mp4', 'video'],
    ['片段.bin', 'video'],
    ['照片.JPG', 'image'],
  ])
})

it('视频气泡像图片一样展示封面与居中播放标志，点击打开查看器自动播放', async () => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  const vid = { ...item, message_id: 'a0000000-0000-4000-8000-000000000031', seq: 1, content: '',
    category: 'other' as const, file_name: '发出的视频.mp4', file_size: 2048 }
  const host = document.createElement('div')
  document.body.appendChild(host)
  const root = createRoot(host)
  const baseProps = {
    room: a, state: { membership: member, version: 1, next: 1, items: [vid] },
    failed: false, hasOlder: false, olderLoading: false, draft: '', sending: false,
    uploading: false, error: '', userId: 12, quote: undefined, onDraft: () => {},
    onSend: () => {}, onFile: () => {}, onDownload: () => {}, onRecall: () => {},
    onQuote: () => {}, onCancelQuote: () => {}, onOlder: () => {}, onRetry: () => {},
    onError: () => {}, atMenu: false, candidates: [], onAt: () => {},
    onPickMention: () => {}, onCloseAt: () => {}, pending: [], onPending: () => {},
    onRemovePending: () => {}, onMedia: () => Promise.resolve('blob:video-out'),
  }
  await act(async () => { root.render(createElement(ThreadView, baseProps)) })
  await act(async () => {})
  // 归类不准的 mp4 仍按视频气泡展示：封面 + 居中播放标志，而不是文件卡片
  const bubble = host.querySelector<HTMLButtonElement>('button[aria-label="播放视频 发出的视频.mp4"]')
  expect(bubble).not.toBeNull()
  expect(bubble?.querySelector('[class*="videoPlayBadge"]')).not.toBeNull()
  expect(host.textContent).not.toContain('下载 发出的视频.mp4')
  await act(async () => { bubble?.click() })
  const dialog = host.querySelector('[role="dialog"][aria-label="视频预览"]')
  expect(dialog).not.toBeNull()
  const player = dialog?.querySelector('video')
  expect(player).not.toBeNull()
  expect(player?.hasAttribute('controls')).toBe(true)
  expect(player?.hasAttribute('autoplay')).toBe(true)
  await act(async () => { root.unmount() })
  host.remove()
})

it('灯箱支持在媒体序列中左右切换，单项隐藏切换按钮并显示计数', async () => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  const host = document.createElement('div')
  document.body.appendChild(host)
  const root = createRoot(host)
  const img = { ...item, message_id: 'a0000000-0000-4000-8000-000000000011', category: 'image' as const, file_name: '图1.png' }
  const vid = { ...item, message_id: 'a0000000-0000-4000-8000-000000000012', category: 'video' as const, file_name: '演示.mp4' }
  const list = [{ line: img, kind: 'image' as const }, { line: vid, kind: 'video' as const }]
  const switched: number[] = []
  const render = (index: number, kind: 'image' | 'video', url: string) => createElement(Lightbox, {
    title: '图1.png', url, kind, items: list, index,
    onSwitch: (next) => { switched.push(next) }, onDownload: () => {}, onClose: () => {},
  })
  await act(async () => { root.render(render(0, 'image', 'blob:img1')) })
  expect(host.textContent).toContain('1/2')
  expect(host.querySelector('img')).not.toBeNull()
  await act(async () => { host.querySelector<HTMLButtonElement>('button[aria-label="下一张"]')?.click() })
  expect(switched).toEqual([1])
  await act(async () => { root.render(render(1, 'video', 'blob:vid1')) })
  // 切到视频：渲染 video 播放器并隐藏图片缩放工具栏
  expect(host.querySelector('video')).not.toBeNull()
  expect(host.querySelector('button[aria-label="放大"]')).toBeNull()
  await act(async () => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }))
  })
  expect(switched).toEqual([1, 0])
  // 单项序列不显示切换按钮
  await act(async () => {
    root.render(createElement(Lightbox, {
      title: '图1.png', url: 'blob:img1', items: [list[0]!], index: 0,
      onSwitch: () => {}, onDownload: () => {}, onClose: () => {},
    }))
  })
  expect(host.querySelector('button[aria-label="上一张"]')).toBeNull()
  expect(host.querySelector('button[aria-label="下一张"]')).toBeNull()
  await act(async () => { root.unmount() })
  host.remove()
})

it('视频消息渲染播放气泡，点击打开查看器而非直接下载，视频不按文件卡片展示', () => {
  const vid = { ...item, content: '', file_name: '演示.mp4', file_size: 1024, category: 'video' as const }
  const html = renderToString(createElement(ThreadView, {
    room: a, state: { membership: member, version: 1, next: 1, items: [vid] },
    failed: false, hasOlder: false, olderLoading: false, draft: '', sending: false,
    uploading: false, error: '', userId: 1, quote: undefined, onDraft: () => {},
    onSend: () => {}, onFile: () => {}, onDownload: () => {}, onRecall: () => {},
    onQuote: () => {}, onCancelQuote: () => {}, onOlder: () => {}, onRetry: () => {}, onError: () => {},
    atMenu: false, candidates: [], onAt: () => {}, onPickMention: () => {}, onCloseAt: () => {},
    pending: [], onPending: () => {}, onRemovePending: () => {},
    onMedia: () => Promise.resolve('blob:video'),
  }))
  // 初始 loading 态即可渲染，不再显示「文件」类型徽章卡片
  expect(html).toContain('视频加载中')
  expect(html).not.toContain('msgFileTitle')
})

it('文件卡片单击下载、双击用默认应用打开', async () => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  const doc = { ...item, content: '', file_name: '方案.pdf', file_size: 1024, category: 'document' as const }
  const opened: string[] = []
  const downloaded: string[] = []
  const host = document.createElement('div')
  document.body.appendChild(host)
  const root = createRoot(host)
  await act(async () => {
    root.render(createElement(ThreadView, {
      room: a, state: { membership: member, version: 1, next: 1, items: [doc] },
      failed: false, hasOlder: false, olderLoading: false, draft: '', sending: false,
      uploading: false, error: '', userId: 1, quote: undefined, onDraft: () => {},
      onSend: () => {}, onFile: () => {}, onDownload: (line) => { downloaded.push(line.message_id) },
      onOpenFile: (line) => { opened.push(line.message_id) },
      onRecall: () => {}, onQuote: () => {}, onCancelQuote: () => {}, onOlder: () => {}, onRetry: () => {},
      onError: () => {}, atMenu: false, candidates: [], onAt: () => {}, onPickMention: () => {},
      onCloseAt: () => {}, onMedia: () => Promise.resolve(''), pending: [], onPending: () => {},
      onRemovePending: () => {},
    }))
  })
  const btn = host.querySelector<HTMLButtonElement>('button[aria-label="下载 方案.pdf"]')
  expect(btn).not.toBeNull()
  await act(async () => { btn?.click() })
  expect(downloaded).toEqual([item.message_id])
  expect(opened).toEqual([])
  await act(async () => { btn?.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })) })
  expect(opened).toEqual([item.message_id])
  await act(async () => { root.unmount() })
  host.remove()
})

it('Thread 打开文件：未落盘先保存落盘再调系统打开，失败回退错误提示', async () => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  const doc = { ...item, message_id: 'a0000000-0000-4000-8000-000000000021', content: '',
    file_name: '方案.pdf', file_size: 1024, category: 'document' as const }
  const savedCalls: string[] = []
  const opened: string[] = []
  const files = {
    canSaveAs: true,
    save: async (source: { name?: string }) => {
      savedCalls.push(source.name ?? '')
      return { status: 'saved' as const, path: '/tmp/chat/方案.pdf' }
    },
    openPath: async (path: string) => {
      opened.push(path)
      return { ok: true }
    },
  }
  const fake = {
    sync: async () => ({ membership: member, version: 1, next: 1, items: [doc] }),
    download: async () => new Blob(['x'], { type: 'application/pdf' }),
    read: async () => true,
    members: async () => [],
    directory: async () => [],
    onChanged: () => {},
  } as unknown as ChatSource
  const host = document.createElement('div')
  document.body.appendChild(host)
  const root = createRoot(host)
  await act(async () => { host.tabIndex = -1; root.render(createElement(Thread, {
    room: room({ kind: 'direct', name: '韩信', membership_id: conv }),
    source: fake, userId: 12, onChanged: () => {}, fileActions: files,
  })) })
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)) })
  const btn = host.querySelector<HTMLButtonElement>('button[aria-label="下载 方案.pdf"]')
  expect(btn).not.toBeNull()
  await act(async () => { btn?.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })) })
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)) })
  expect(savedCalls).toEqual(['方案.pdf'])
  expect(opened).toEqual(['/tmp/chat/方案.pdf'])
  await act(async () => { root.unmount() })
  host.remove()
})

it('文件消息右键菜单在提供 onOpenFile 时显示用默认应用打开并回调', () => {
  const file = { ...item, content: '', file_name: '图纸.pdf', file_size: 2048, category: 'document' as const }
  const withOpen = renderToString(createElement(MessageMenu, { line: file, mine: false, x: 5, y: 6,
    onDownload: () => {}, onOpenFile: () => {}, onRecall: () => {}, onQuote: () => {}, onClose: () => {} }))
  expect(withOpen).toContain('用默认应用打开')
  expect(withOpen).toContain('另存为')
  // 用默认应用打开必须排在菜单第一位（先于引用回复与另存为）
  expect(withOpen.indexOf('用默认应用打开')).toBeLessThan(withOpen.indexOf('引用回复'))
  expect(withOpen.indexOf('用默认应用打开')).toBeLessThan(withOpen.indexOf('另存为'))
  const withoutOpen = renderToString(createElement(MessageMenu, { line: file, mine: false, x: 5, y: 6,
    onDownload: () => {}, onRecall: () => {}, onQuote: () => {}, onClose: () => {} }))
  expect(withoutOpen).not.toContain('用默认应用打开')
  expect(withoutOpen).toContain('另存为')
  // 文本消息不展示该菜单项
  const text = renderToString(createElement(MessageMenu, { line: item, mine: false, x: 5, y: 6,
    onDownload: () => {}, onOpenFile: () => {}, onRecall: () => {}, onQuote: () => {}, onClose: () => {} }))
  expect(text).not.toContain('用默认应用打开')
})

it('引用条渲染在输入框容器内（与输入框同框），而非独立在框外', () => {
  const quoted = { ...item, sender_name: '张博', file_name: '核心概念和知识要素的区别.pdf', content: '' }
  const html = renderToString(createElement(ThreadView, {
    room: a, state: { membership: member, version: 1, next: 1, items: [item] },
    failed: false, hasOlder: false, olderLoading: false, draft: '', sending: false,
    uploading: false, error: '', userId: 1, quote: quoted, onDraft: () => {},
    onSend: () => {}, onFile: () => {}, onDownload: () => {}, onRecall: () => {},
    onQuote: () => {}, onCancelQuote: () => {}, onOlder: () => {}, onRetry: () => {}, onError: () => {},
    atMenu: false, candidates: [], onAt: () => {}, onPickMention: () => {}, onCloseAt: () => {},
    pending: [], onPending: () => {}, onRemovePending: () => {},
    onMedia: () => Promise.resolve(''),
  }))
  expect(html).toContain('张博')
  expect(html).toContain('[文件] 核心概念和知识要素的区别.pdf')
  // 引用条必须出现在输入区容器内部（composer 类名块内、textarea 之前）
  const composerAt = html.indexOf('composer')
  const quoteAt = html.indexOf('composerQuote')
  const areaAt = html.indexOf('inputArea')
  expect(composerAt).toBeGreaterThanOrEqual(0)
  expect(quoteAt).toBeGreaterThan(composerAt)
  expect(areaAt).toBeGreaterThan(quoteAt)
})

it('消息缺少发送者头像时回退：优先同发送者的历史头像，其次成员与通讯录头像', () => {
  const group = room({ kind: 'group', name: '项目群', membership_id: conv })
  const noAvatar = { ...item, message_id: 'b0000000-0000-4000-8000-000000000001', sender_id: 12,
    sender_name: '少仕管理员用户', sender_avatar: '', content: '无头像消息' }
  const withAvatar = { ...item, message_id: 'b0000000-0000-4000-8000-000000000002', sender_id: 12,
    sender_name: '少仕管理员用户', sender_avatar: 'https://img.example/admin.jpg', content: '带头像消息' }
  const mate = { id: 30, name: '韩信', avatar: 'https://img.example/hanxin.jpg', department: '试制测试组',
    position: '测试工程师', admin: false }
  const html = renderToString(createElement(ThreadView, {
    room: group, state: { membership: member, version: 1, next: 1, items: [noAvatar, withAvatar] },
    failed: false, hasOlder: false, olderLoading: false, draft: '', sending: false,
    uploading: false, error: '', userId: 1, quote: undefined, onDraft: () => {},
    onSend: () => {}, onFile: () => {}, onDownload: () => {}, onRecall: () => {},
    onQuote: () => {}, onCancelQuote: () => {}, onOlder: () => {}, onRetry: () => {}, onError: () => {},
    atMenu: false, candidates: [], members: [{ ...mate, id: 12, name: '少仕管理员用户',
      avatar: 'https://img.example/member.jpg' }], directory: [], onAt: () => {}, onPickMention: () => {},
    onCloseAt: () => {}, onMedia: () => Promise.resolve(''), pending: [], onPending: () => {},
    onRemovePending: () => {},
  }))
  // 两条消息的头像都应渲染为图片地址（同发送者历史头像优先于成员头像）
  expect(html).toContain('https://img.example/admin.jpg')
  expect(html.match(/avatarImg/g)?.length ?? 0).toBeGreaterThanOrEqual(2)

  const fallback = renderToString(createElement(ThreadView, {
    room: group, state: { membership: member, version: 1, next: 1, items: [noAvatar] },
    failed: false, hasOlder: false, olderLoading: false, draft: '', sending: false,
    uploading: false, error: '', userId: 1, quote: undefined, onDraft: () => {},
    onSend: () => {}, onFile: () => {}, onDownload: () => {}, onRecall: () => {},
    onQuote: () => {}, onCancelQuote: () => {}, onOlder: () => {}, onRetry: () => {}, onError: () => {},
    atMenu: false, candidates: [], members: [], directory: [{ ...mate, id: 12, name: '少仕管理员用户',
      avatar: 'https://img.example/directory.jpg' }], onAt: () => {}, onPickMention: () => {},
    onCloseAt: () => {}, onMedia: () => Promise.resolve(''), pending: [], onPending: () => {},
    onRemovePending: () => {},
  }))
  expect(fallback).toContain('https://img.example/directory.jpg')
})
