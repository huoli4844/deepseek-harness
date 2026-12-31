/** 聊天面板容器：租户开关检查、会话与通讯录双页签编排、多端提示与新建会话，状态集中在容器层。 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { randomUUID } from '@deepseek-ai/dsh-util-crypto'
import type { ActionInput, ChatSession, ChatSettings, Pane, Person, Room } from './model.ts'
import { SESSION_LABELS } from './model.ts'
import { createChatSource } from './source.ts'
import { filterRooms } from './viewmodel.ts'
import { ContactCard } from './ContactCard.tsx'
import { ContactsPane } from './ContactsPane.tsx'
import { ConversationList } from './ConversationList.tsx'
import { NewChatDialog } from './NewChatDialog.tsx'
import { StatusPane } from './StatusPane.tsx'
import { Thread } from './Thread.tsx'
import css from './chat.module.css'

/**
 * 编排面板级生命周期：先读租户开关，启用后长轮询会话增量，通讯录懒加载，卸载时取消全部请求。
 * @returns 聊天面板节点。
 */
export function ChatPanel() {
  const [source] = useState(createChatSource)
  const [settings, setSettings] = useState<ChatSettings>()
  const [settingsFailed, setSettingsFailed] = useState(false)
  const [settingsAttempt, setSettingsAttempt] = useState(0)
  const [enableBusy, setEnableBusy] = useState(false)
  const [rooms, setRooms] = useState<readonly Room[]>([])
  const [roomsReady, setRoomsReady] = useState(false)
  const [roomsFailed, setRoomsFailed] = useState(false)
  const [sessions, setSessions] = useState<readonly ChatSession[]>([])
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
  // 新建会话后列表要按会话标识找到成员期再选中，避免用错误键值预选。
  const reload = useCallback(() => { updateRef.current() }, [])
  useEffect(() => {
    const life = new AbortController()
    setSettingsFailed(false)
    void source.settings(life.signal).then((value) => {
      setSettings(value)
    }, () => {
      if (!life.signal.aborted) setSettingsFailed(true)
    })
    return () => { life.abort() }
  }, [source, settingsAttempt])
  useEffect(() => {
    if (settings?.enabled !== true) return
    const life = new AbortController()
    const signal = life.signal
    let timer: ReturnType<typeof setTimeout>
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
    function watch() {
      if (signal.aborted) return
      void source.wait(signal).then(watch, () => {
        if (!signal.aborted) timer = setTimeout(watch, 10000)
      })
      update()
    }
    updateRef.current = update
    void source.sessions(signal).then(setSessions, () => { setSessions([]) })
    watch()
    const onFocus = () => {
      update()
      void source.sessions(signal).then(setSessions, () => { setSessions([]) })
    }
    window.addEventListener('focus', onFocus, { signal })
    window.addEventListener('online', update, { signal })
    document.addEventListener('visibilitychange', update, { signal })
    return () => { life.abort(); clearTimeout(timer) }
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
  const backToConversations = useCallback(() => { choose('') }, [])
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
  const enabled = settings?.enabled === true
  const visible = filterRooms(rooms, keyword)
  const room = rooms.find(item => item.membership_id === selected)
  const contact = directory.find(item => item.id === contactId)
  return <section className={css.panel}>
    {!enabled && <StatusPane variant={settings === undefined ? (settingsFailed ? 'error' : 'loading') : 'disabled'}
      admin={settings?.admin} busy={enableBusy} onEnable={enableChat}
      onRetry={retrySettings} />}
    {enabled && <>
      {sessions.length > 1 && <p className={css.sessionBanner} role="note">
        你还在 {sessions.length - 1} 个其他端使用聊天（{sessions.slice(0, 3)
          .map(item => SESSION_LABELS[item.client_type]).join('、')}…）</p>}
      {roomsFailed && <p className={css.listError} role="alert">
        会话同步失败，请检查登录状态和聊天权限 <button type="button" className={css.linkBtn}
          onClick={reload}>重试</button></p>}
      {contactError !== '' && <p className={css.listError} role="alert">{contactError}</p>}
      <div className={css.shell}>
        <div className={css.listCol}>
          <div className={css.tabs} role="tablist" aria-label="聊天视图切换">
            <button type="button" role="tab" aria-selected={pane === 'chats'}
              className={pane === 'chats' ? css.tabOn : css.tab} onClick={showChats}>会话</button>
            <button type="button" role="tab" aria-selected={pane === 'contacts'}
              className={pane === 'contacts' ? css.tabOn : css.tab} onClick={showContacts}>通讯录</button>
          </div>
          {pane === 'chats' ? <ConversationList rooms={visible} keyword={keyword}
            selected={selected} onKeyword={setKeyword} onSelect={choose}
            onCreate={openChat} onAct={actOnRoom} onRead={readRoom}
            onGroupMembers={loadGroupMembers} />
            : <ContactsPane directory={directory} keyword={contactKeyword} loading={dirLoading}
              selectedId={contactId} onKeyword={setContactKeyword} onSelect={pickContact}
              onRetry={loadDirectory} />}
        </div>
        {pane === 'contacts' && (contact === undefined
          ? <StatusPane variant="pick" />
          : <ContactCard person={contact} busy={messageBusy} onMessage={startDirect} />)}
        {pane === 'chats' && (room === undefined
          ? <StatusPane variant={roomsReady && rooms.length === 0 ? 'empty' : 'none'} onCreate={openChat} />
          : <Thread key={room.membership_id} room={room} source={source} userId={settings.user_id}
            onBack={backToConversations} onChanged={reload} />)}
      </div>
    </>}
    <NewChatDialog open={dialog} directory={directory} keyword={dirKeyword} selected={picked} groupName={groupName}
      busy={dialogBusy} error={dialogError} onKeyword={setDirKeyword} onToggle={togglePick}
      onGroupName={setGroupName} onSubmit={submitChat} onClose={closeDialog} />
  </section>
}
