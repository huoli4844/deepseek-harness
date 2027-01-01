/** 会话列表展示：微信式扁平行、搜索、未读标记与右键操作菜单，纯组件不持有状态。 */
import { useCallback, useState } from 'react'
import { IconPlusOutlineRegular, IconSearchOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { ActionInput, Person, Room } from './model.ts'
import { Avatar } from './Avatar.tsx'
import { GroupAvatar } from './GroupAvatar.tsx'
import { formatStamp, splitPinned } from './viewmodel.ts'
import css from './chat.module.css'

interface Props {
  /** 已按关键词过滤后的会话。 */
  readonly rooms: readonly Room[]
  readonly keyword: string
  readonly selected: string
  readonly onKeyword: (value: string) => void
  readonly onSelect: (membership: string) => void
  readonly onCreate: () => void
  /** 右键菜单触发的会话操作（置顶、免打扰）。 */
  readonly onAct: (room: Room, input: ActionInput) => void
  /** 右键菜单触发的标为已读。 */
  readonly onRead: (room: Room) => void
  /** 群聊聚合头像的成员加载通道。 */
  readonly onGroupMembers: (room: Room) => Promise<readonly Person[]>
}

/**
 * 渲染会话列表；置顶会话排在最前但不带分组标签，行右键弹出微信式操作菜单。
 * @param props - 列表数据与回调。
 * @returns 列表节点。
 */
export function ConversationList(props: Props) {
  const { pinned, rest } = splitPinned(props.rooms)
  const [menu, setMenu] = useState<{ room: Room; x: number; y: number }>()
  const close = useCallback(() => { setMenu(undefined) }, [])
  return <div className={css.list}>
    <div className={css.listTop}>
      <span className={css.searchWrap}>
        <IconSearchOutlineRegular size={13} className={css.searchIcon} />
        <input className={css.search} type="search" placeholder="搜索" aria-label="搜索会话"
          value={props.keyword} onChange={(e) => { props.onKeyword(e.target.value) }} />
      </span>
      <button type="button" className={css.toolBtn} aria-label="发起聊天" title="发起聊天"
        onClick={props.onCreate}><IconPlusOutlineRegular size={15} /></button>
    </div>
    <div className={css.listScroll} role="tabpanel">
      {[...pinned, ...rest].map(room => row(room, props, setMenu))}
      {props.rooms.length === 0 && <p className={css.listEmpty} role="status">没有匹配的会话</p>}
    </div>
    {menu !== undefined && <RowMenu room={menu.room} x={menu.x} y={menu.y}
      onAct={props.onAct} onRead={props.onRead} onClose={close} />}
  </div>
}

function row(room: Room, props: Props, setMenu: (menu: { room: Room; x: number; y: number }) => void) {
  const active = props.selected === room.membership_id
  return <button type="button" key={room.membership_id}
    className={active ? css.convOn : css.conv} onClick={() => { props.onSelect(room.membership_id) }}
    onContextMenu={(e) => { e.preventDefault(); setMenu({ room, x: e.clientX, y: e.clientY }) }}>
    {room.kind === 'direct'
      ? <Avatar name={room.name} src={room.avatar} />
      : <GroupAvatar room={room} load={props.onGroupMembers} />}
    <span className={css.convMid}>
      <span className={css.convLine}>
        <b className={css.convName}>{room.name}</b>
        <time className={css.convTime}>{formatStamp(room.updated_at)}</time>
      </span>
      <span className={css.convLine}>
        <span className={css.convPreview}>{room.preview}</span>
        {room.muted && <span className={css.muteTag}>免打扰</span>}
        {room.unread > 0 && <b className={css.badge} aria-label={`${room.unread} 条未读`}>
          {room.unread > 99 ? '99+' : room.unread}</b>}
      </span>
    </span>
  </button>
}

/** 微信式右键菜单：标为已读、置顶与免打扰切换；菜单项按会话状态动态生成。 */
export function RowMenu(props: {
  readonly room: Room
  readonly x: number
  readonly y: number
  readonly onAct: (room: Room, input: ActionInput) => void
  readonly onRead: (room: Room) => void
  readonly onClose: () => void
}) {
  const { room, onClose } = props
  const run = (input: ActionInput) => {
    props.onAct(room, input)
    onClose()
  }
  return <>
    <div className={css.menuBackdrop} onClick={onClose}
      onContextMenu={(e) => { e.preventDefault(); onClose() }} />
    <div className={css.menu} role="menu" aria-label={`会话「${room.name}」操作`}
      style={{ left: props.x, top: props.y }}>
      {room.unread > 0 && <button type="button" role="menuitem" className={css.menuItem}
        onClick={() => { props.onRead(room); onClose() }}>标为已读</button>}
      <button type="button" role="menuitem" className={css.menuItem}
        onClick={() => { run({ action: 'pin', enabled: !room.pinned }) }}>
        {room.pinned ? '取消置顶' : '置顶该聊天'}</button>
      <button type="button" role="menuitem" className={css.menuItem}
        onClick={() => { run({ action: 'mute', enabled: !room.muted }) }}>
        {room.muted ? '开启消息提醒' : '消息免打扰'}</button>
    </div>
  </>
}
