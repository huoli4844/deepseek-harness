/** 聊天面板容器：租户开关检查、会话与通讯录双页签编排与新建会话，状态集中在容器层。 */
import { useCallback, useEffect, useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent } from 'react'
import { randomUUID } from '@deepseek-ai/dsh-util-crypto'
import { IconSettingsOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { ActionInput, ChatSettings, Pane, Person, Room } from './model.ts'
import { createChatSource } from './source.ts'
import { derivePushUrl, startPushWatcher } from './realtime.ts'
import { ensureCacheOwner, loadChatFolder, saveChatFolder } from './chat-store.ts'
import { clampListWidth, filterRooms, LIST_WIDTH_DEFAULT, LIST_WIDTH_MAX, LIST_WIDTH_MIN } from './viewmodel.ts'
import { ContactCard } from './ContactCard.tsx'
import { ContactsPane } from './ContactsPane.tsx'
import { ConversationList } from './ConversationList.tsx'
import { ImSettings } from './ImSettings.tsx'
import { NewChatDialog } from './NewChatDialog.tsx'
import { StatusPane } from './StatusPane.tsx'
import { Thread } from './Thread.tsx'
import css from './chat.module.css'

/**
 * 编排面板级生命周期：先读租户开关，启用后监听推送并在断线时回退长轮询，通讯录懒加载，卸载时取消全部请求。
 * @param props - 宿主注入的能力集合：fileActions 为桌面端原生文件操作，pickDirectory 为原生目录选择（Web 端缺省）。
 * @returns 聊天面板节点。
 */
export function ChatPanel(props: { readonly fileActions?: unknown
  readonly pickDirectory?: (() => Promise<string | null>) | undefined }) {
  const [source] = useState(createChatSource)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [chatFolder, setChatFolder] = useState(loadChatFolder)
  const onChatFolder = useCallback((value: string) => {
    setChatFolder(value)
    saveChatFolder(value)
  }, [])
  const closeSettings = useCallback(() => { setSettingsOpen(false) }, [])
  const [settings, setSettings] = useState<ChatSettings>()
  const [settingsFailed, setSettingsFailed] = useState(false)
  const [settingsAttempt, setSettingsAttempt] = useState(0)
  const [enableBusy, setEnableBusy] = useState(false)
  const [rooms, setRooms] = useState<readonly Room[]>([])
  const [roomsReady, setRoomsReady] = useState(false)
  const [roomsFailed, setRoomsFailed] = useState(false)
  const [keyword, setKeyword] = useState('')
  const [selected, choose] = useState('')
  const [dialog, openDialog] = useState(false)
  const [directory, setDirectory] = useState<readonly Person[]>([])
  const [dirKeyword, setDirKeyword] = useState('')
  const [picked, setPicked] = useState<readonly number[]>([])
  const [groupName, setGroupName] = useState('')
  const [dialogBusy, setDialogBusy] = useState(false)
  const [dialogError, setDialogError] = useState('')
  const [pane, setPane] = useState<Pane>('chats')
  const [contactId, setContactId] = useState<number>()
  const [contactKeyword, setContactKeyword] = useState('')
  const [dirLoading, setDirLoading] = useState(false)
  const [messageBusy, setMessageBusy] = useState(false)
  const [contactError, setContactError] = useState('')
  const updateRef = useRef<() => void>(() => {})
  const pending = useRef('')
  const shellRef = useRef<HTMLDivElement>(null)
  const [listWidth, setListWidth] = useState(LIST_WIDTH_DEFAULT)
  const [resizing, setResizing] = useState(false)
  // 新建会话后列表要按会话标识找到成员期再选中，避免用错误键值预选。
  const reload = useCallback(() => { updateRef.current() }, [])
  useEffect(() => {
    const life = new AbortController()
    setSettingsFailed(false)
    void source.settings(life.signal).then((value) => {
      setSettings(value)
      // 本地消息快照按账号归属：换账号打开面板时先清库再记录，防止跨账号串数据。
      void ensureCacheOwner(value.user_id)
    }, () => {
      if (!life.signal.aborted) setSettingsFailed(true)
    })
    return () => { life.abort() }
  }, [source, settingsAttempt])
  useEffect(() => {
    if (settings?.enabled !== true) return
    const life = new AbortController()
    const signal = life.signal
    let timer: ReturnType<typeof setTimeout> | undefined
    let turn = 0
    function update() {
      const mine = ++turn
      void source.list(signal).then((rows) => {
        if (signal.aborted || mine !== turn) return
        setRooms(rows)
        setRoomsReady(true)
        setRoomsFailed(false)
        if (pending.current !== '') {
          const hit = rows.find(item => item.id === pending.current)
          if (hit !== undefined) {
            choose(hit.membership_id)
            pending.current = ''
          }
        }
      }, () => {
        if (!signal.aborted && mine === turn) {
          setRooms([])
          setRoomsReady(false)
          setRoomsFailed(true)
        }
      })
    }
    // 推送不可用时长轮询兜底；推送恢复后停止轮询，避免双通道重复刷新。
    let polling = false
    function poll() {
      if (polling || signal.aborted) return
      polling = true
      const step = () => {
        if (signal.aborted || !polling) return
        void source.wait(signal).then(() => {
          if (!polling || signal.aborted) return
          update()
          step()
        }, () => {
          if (polling && !signal.aborted) timer = setTimeout(step, 10000)
        })
      }
      step()
    }
    function stopPoll() {
      polling = false
      if (timer !== undefined) {
        clearTimeout(timer)
        timer = undefined
      }
    }
    updateRef.current = update
    update()
    const stopPush = startPushWatcher({
      signal,
      ticket: () => source.ticket(signal),
      url: derivePushUrl(window.location),
      open: (target, protocols) => new WebSocket(target, [...protocols]),
      onChange: update,
      onDown: poll,
      onUp: stopPoll,
    })
    // 推送只作提醒，即使连接仍在，丢失的撤回通知也能通过定时同步补齐。
    const reconcile = setInterval(() => {
      if (!polling && !document.hidden) update()
    }, 30_000)
    const onFocus = () => { update() }
    window.addEventListener('focus', onFocus, { signal })
    window.addEventListener('online', update, { signal })
    document.addEventListener('visibilitychange', update, { signal })
    return () => { clearInterval(reconcile); life.abort(); stopPush(); stopPoll() }
  }, [source, settings])
  function fresh(): AbortSignal | undefined {
    if (settings?.enabled !== true) return undefined
    return new AbortController().signal
  }
  const retrySettings = useCallback(() => {
    setSettingsAttempt(n => n + 1)
  }, [])
  // 通讯录懒加载：首次切页签或开弹窗时拉一次，失败后可重试。
  const loadDirectory = useCallback(() => {
    if (directory.length > 0 || dirLoading) return
    const signal = fresh()
    if (signal === undefined) return
    setDirLoading(true)
    void source.directory(signal).then((rows) => {
      setDirectory(rows)
    }, () => {
      setDirectory([])
    }).finally(() => { setDirLoading(false) })
  }, [directory.length, dirLoading, source, settings])
  const showChats = useCallback(() => { setPane('chats') }, [])
  // 右键菜单操作：pin/mute 走 actions 契约，标为已读推进到服务端最新序号。
  const actOnRoom = useCallback((target: Room, input: ActionInput) => {
    const signal = fresh()
    if (signal === undefined) return
    void source.act(target, input, signal).then(reload, () => { reload() })
  }, [source, settings, reload])
  const readRoom = useCallback((target: Room) => {
    const signal = fresh()
    if (signal === undefined) return
    void source.read(target, target.latest_seq, signal).then(reload, () => { reload() })
  }, [source, settings, reload])
  const showContacts = useCallback(() => { setPane('contacts'); loadDirectory() }, [loadDirectory])
  const pickContact = useCallback((person: Person) => {
    setContactId(person.id)
    setContactError('')
  }, [])
  const startDirect = useCallback(() => {
    const signal = fresh()
    const person = directory.find(item => item.id === contactId)
    if (person === undefined || signal === undefined || messageBusy) return
    setContactError('')
    setMessageBusy(true)
    void source.openDirect(person.id, signal).then((id) => {
      pending.current = id
      setPane('chats')
      reload()
    }, () => {
      setContactError('私聊创建未确认，请重试')
    }).finally(() => { setMessageBusy(false) })
  }, [directory, contactId, messageBusy, source, settings, reload])
  const togglePick = useCallback((id: number) => {
    setPicked(picked.includes(id) ? picked.filter(item => item !== id) : [...picked, id])
  }, [picked])
  const openChat = useCallback(() => {
    openDialog(true)
    setDialogError('')
    setPicked([])
    setGroupName('')
    setDirKeyword('')
    loadDirectory()
  }, [loadDirectory])
  const closeDialog = useCallback(() => {
    openDialog(false)
    setDialogBusy(false)
    setDialogError('')
  }, [])
  const submitChat = useCallback(() => {
    const signal = fresh()
    if (signal === undefined || dialogBusy) return
    const after = (id: string) => {
      closeDialog()
      pending.current = id
      reload()
    }
    const fail = () => { setDialogError('会话创建未确认，请重试') }
    const settle = () => { setDialogBusy(false) }
    if (picked.length === 1) {
      const receiver = picked[0]
      if (receiver === undefined) return
      setDialogBusy(true)
      void source.openDirect(receiver, signal).then(after, fail).finally(settle)
      return
    }
    if (groupName.trim() === '') {
      setDialogError('请先填写群聊名称')
      return
    }
    setDialogBusy(true)
    void source.createGroup(groupName.trim(), picked, randomUUID(), signal).then(after, fail).finally(settle)
  }, [settings, dialogBusy, picked, groupName, closeDialog, reload, source])
  const enableChat = useCallback(() => {
    const signal = fresh()
    if (signal === undefined) return
    setEnableBusy(true)
    void source.setChatEnabled(true, signal).then(() => {
      setSettingsAttempt(n => n + 1)
      reload()
    }, () => {}).finally(() => { setEnableBusy(false) })
  }, [settings, source, reload])
  // 会话列表的群聊聚合头像走独立成员请求，组件内部自带缓存去重。
  const loadGroupMembers = useCallback((target: Room) =>
    source.members(target, new AbortController().signal), [source])
  // 列表栏宽度分隔条：指针拖动以舞台左缘为基准换算宽度，键盘左右方向键每次微调 16px。
  const onDividerDown = useCallback((event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    setResizing(true)
  }, [])
  const onDividerMove = useCallback((event: PointerEvent<HTMLDivElement>) => {
    if (!resizing) return
    const shell = shellRef.current
    if (shell === null) return
    setListWidth(clampListWidth(event.clientX - shell.getBoundingClientRect().left))
  }, [resizing])
  const endResize = useCallback(() => { setResizing(false) }, [])
  const onDividerKey = useCallback((event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'ArrowLeft') { event.preventDefault(); setListWidth(w => clampListWidth(w - 16)) }
    else if (event.key === 'ArrowRight') { event.preventDefault(); setListWidth(w => clampListWidth(w + 16)) }
  }, [])
  const enabled = settings?.enabled === true
  const visible = filterRooms(rooms, keyword)
  const room = rooms.find(item => item.membership_id === selected)
  const contact = directory.find(item => item.id === contactId)
  return <section className={css.panel}>
    {!enabled && <StatusPane variant={settings === undefined ? (settingsFailed ? 'error' : 'loading') : 'disabled'}
      admin={settings?.admin} busy={enableBusy} onEnable={enableChat}
      onRetry={retrySettings} />}
    {enabled && <>
      {roomsFailed && <p className={css.listError} role="alert">
        会话同步失败，请检查登录状态和聊天权限 <button type="button" className={css.linkBtn}
          onClick={reload}>重试</button></p>}
      {contactError !== '' && <p className={css.listError} role="alert">{contactError}</p>}
      <div ref={shellRef} className={resizing ? css.shellResizing : css.shell}>
        <div className={css.listCol} style={{ width: listWidth }}>
          <div className={css.tabs} role="tablist" aria-label="聊天视图切换">
            <button type="button" role="tab" aria-selected={pane === 'chats'}
              className={pane === 'chats' ? css.tabOn : css.tab} onClick={showChats}>会话</button>
            <button type="button" role="tab" aria-selected={pane === 'contacts'}
              className={pane === 'contacts' ? css.tabOn : css.tab} onClick={showContacts}>通讯录</button>
            <button type="button" className={css.gearBtn} aria-label="聊天设置" title="聊天设置"
              onClick={() => { setSettingsOpen(true) }}>
              <IconSettingsOutlineRegular size={16} />
            </button>
          </div>
          {pane === 'chats' ? <ConversationList rooms={visible} keyword={keyword}
            selected={selected} onKeyword={setKeyword} onSelect={choose}
            onCreate={openChat} onAct={actOnRoom} onRead={readRoom}
            onGroupMembers={loadGroupMembers} />
            : <ContactsPane directory={directory} keyword={contactKeyword} loading={dirLoading}
              selectedId={contactId} onKeyword={setContactKeyword} onSelect={pickContact}
              onRetry={loadDirectory} />}
        </div>
        <div role="separator" aria-orientation="vertical" aria-label="拖动调整列表宽度"
          aria-valuemin={LIST_WIDTH_MIN} aria-valuemax={LIST_WIDTH_MAX} aria-valuenow={listWidth}
          tabIndex={0} title="拖动或用左右方向键调整列表宽度"
          className={resizing ? css.shellDividerOn : css.shellDivider}
          onPointerDown={onDividerDown} onPointerMove={onDividerMove}
          onPointerUp={endResize} onPointerCancel={endResize} onKeyDown={onDividerKey} />
        {pane === 'contacts' && (contact === undefined
          ? <StatusPane variant="pick" />
          : <ContactCard person={contact} busy={messageBusy} onMessage={startDirect} />)}
        {pane === 'chats' && (room === undefined
          ? <StatusPane variant={roomsReady && rooms.length === 0 ? 'empty' : 'none'} onCreate={openChat} />
          : <Thread key={room.membership_id} room={room} source={source} userId={settings.user_id}
            onChanged={reload} fileActions={props.fileActions} chatFolder={chatFolder} />)}
      </div>
    </>}
    <NewChatDialog open={dialog} directory={directory} keyword={dirKeyword} selected={picked} groupName={groupName}
      busy={dialogBusy} error={dialogError} onKeyword={setDirKeyword} onToggle={togglePick}
      onGroupName={setGroupName} onSubmit={submitChat} onClose={closeDialog} />
    <ImSettings open={settingsOpen} folder={chatFolder} onFolder={onChatFolder}
      pickDirectory={props.pickDirectory} onClose={closeSettings} />
  </section>
}
