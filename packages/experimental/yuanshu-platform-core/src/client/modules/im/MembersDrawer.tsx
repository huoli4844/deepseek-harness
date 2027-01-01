/** 成员与管理抽屉：成员列表、群名公告编辑、邀请成员、成员操作菜单与群主管理动作。 */
import { useCallback, useEffect, useState } from 'react'
import type { ActionInput, Person, Room } from './model.ts'
import { Avatar } from './Avatar.tsx'
import css from './chat.module.css'

interface Props {
  readonly room: Room
  readonly members: readonly Person[]
  readonly loading: boolean
  readonly userId: number
  /** 全租户通讯录，供邀请成员选人；未加载为空数组。 */
  readonly directory: readonly Person[]
  readonly onClose: () => void
  /** 统一动作入口：置顶、免打扰、改名、公告、邀请、转让、管理员、移出、解散、退出等。 */
  readonly onAct: (input: ActionInput) => void
}

/** 两步确认目标；remove/transfer 携带目标成员。 */
type Confirm = { kind: 'transfer' | 'dissolve' | 'quit' | 'remove'; person?: Person } | undefined

/**
 * 渲染右侧管理抽屉；群主可编辑群名公告、邀请与移出成员、设置管理员、转让群主与解散群聊。
 * 部门群与私聊只展示成员列表与管理开关；危险操作一律两步确认。
 * @param props - 会话、成员、通讯录与统一动作回调。
 * @returns 抽屉节点。
 */
export function MembersDrawer(props: Props) {
  const { room, members, userId, directory } = props
  const isOwner = room.kind === 'group' && room.owner_id === userId
  const [nameDraft, setNameDraft] = useState(room.name)
  const [noticeDraft, setNoticeDraft] = useState(room.notice)
  const [inviting, setInviting] = useState(false)
  const [inviteKeyword, setInviteKeyword] = useState('')
  const [picked, setPicked] = useState<readonly number[]>([])
  const [confirm, setConfirm] = useState<Confirm>(undefined)
  const [menu, setMenu] = useState<{ person: Person; x: number; y: number }>()
  // 会话切换或群名公告被同步回来后，重置编辑草稿。
  useEffect(() => { setNameDraft(room.name); setNoticeDraft(room.notice) }, [room.id, room.name, room.notice])
  const act = (input: ActionInput) => {
    setConfirm(undefined)
    setMenu(undefined)
    props.onAct(input)
  }
  const closeMenu = useCallback(() => { setMenu(undefined) }, [])
  const pickAdmin = useCallback(() => {
    if (menu !== undefined) act({ action: 'admin', user_id: menu.person.id, enabled: true })
  }, [menu, act])
  const pickTransfer = useCallback(() => {
    if (menu !== undefined) setConfirm({ kind: 'transfer', person: menu.person })
  }, [menu])
  const pickRemove = useCallback(() => {
    if (menu !== undefined) setConfirm({ kind: 'remove', person: menu.person })
  }, [menu])
  // 邀请候选 = 通讯录去掉自己与已在群的成员，再按关键词裁剪。
  const inviteIds = inviting
    ? directory.filter(person => person.id !== userId && !members.some(m => m.id === person.id)
      && person.name.includes(inviteKeyword))
    : []
  const confirmLabel = (kind: NonNullable<Confirm>['kind'], person?: Person) => {
    if (kind === 'transfer') return `再点一次确认转让给 ${person?.name}`
    if (kind === 'dissolve') return '再点一次确认解散本群'
    if (kind === 'quit') return '再点一次确认退出群聊'
    return `再点一次确认移出 ${person?.name}`
  }
  return <aside className={css.drawer} aria-label="会话成员与管理">
    <header className={css.drawerHead}>
      <b>成员（{room.count}）</b>
      {isOwner && !inviting && <button type="button" className={css.linkBtn}
        onClick={() => { setInviting(true); setPicked([]) }}>添加</button>}
      <button type="button" className={css.toolBtn} aria-label="收起成员面板" onClick={props.onClose}>✕</button>
    </header>
    {isOwner && !inviting && <div className={css.groupEdit}>
      <label className={css.groupEditField}>
        <span>群名称</span>
        <input value={nameDraft} maxLength={60} aria-label="修改群名称"
          onChange={(e) => { setNameDraft(e.target.value) }} />
      </label>
      <button type="button" className={css.linkBtn} disabled={nameDraft.trim() === '' || nameDraft === room.name}
        onClick={() => { act({ action: 'name', value: nameDraft.trim() }) }}>保存群名</button>
      <label className={css.groupEditField}>
        <span>群公告</span>
        <textarea value={noticeDraft} maxLength={500} rows={3} aria-label="修改群公告"
          placeholder="未设置公告" onChange={(e) => { setNoticeDraft(e.target.value) }} />
      </label>
      <button type="button" className={css.linkBtn} disabled={noticeDraft === room.notice}
        onClick={() => { act({ action: 'notice', value: noticeDraft.trim() }) }}>保存公告</button>
    </div>}
    {inviting && <div className={css.groupEdit}>
      <label className={css.groupEditField}>
        <span>搜索成员</span>
        <input value={inviteKeyword} maxLength={50} aria-label="搜索要邀请的成员"
          placeholder="按姓名过滤" onChange={(e) => { setInviteKeyword(e.target.value) }} />
      </label>
    </div>}
    {inviting && <div className={css.inviteBar}>
      <button type="button" className={css.linkBtn} onClick={() => { setInviting(false); setPicked([]) }}>返回</button>
      <button type="button" className={css.linkBtn} disabled={picked.length === 0}
        onClick={() => { act({ action: 'add_member', members: picked }); setInviting(false) }}>
        邀请（{picked.length}）</button>
    </div>}
    <div className={css.memberScroll}>
      {props.loading && <p className={css.listEmpty} role="status">正在加载成员…</p>}
      {!props.loading && inviting && inviteIds.length === 0
        && <p className={css.listEmpty} role="status">没有匹配的可邀请成员</p>}
      {inviting
        ? inviteIds.map(person => <button type="button" key={person.id}
          className={picked.includes(person.id) ? css.personOn : css.personRow}
          onClick={() => { setPicked(list => list.includes(person.id)
            ? list.filter(id => id !== person.id)
            : [...list, person.id]) }}>
          <Avatar name={person.name} src={person.avatar} />
          <span className={css.memberText}>
            <b>{person.name}</b>
            <small>{person.position === '' ? person.department : person.position}</small>
          </span>
        </button>)
        : members.map((person) => {
          const manageable = isOwner && person.id !== userId
          return <div key={person.id} className={manageable ? `${css.member} ${css.memberAct}` : css.member}
            onClick={manageable ? (e) => { setMenu({ person, x: e.clientX, y: e.clientY }) } : undefined}>
            <Avatar name={person.name} src={person.avatar} />
            <span className={css.memberText}>
              <b>{person.name}{person.id === room.owner_id ? ' · 群主' : ''}</b>
              <small>{person.position === '' ? person.department : person.position}</small>
            </span>
          </div>
        })}
    </div>
    <div className={css.drawerOps}>
      <button type="button" className={css.drawerOp} onClick={() => { act({ action: 'pin', enabled: !room.pinned }) }}>
        {room.pinned ? '取消置顶' : '置顶会话'}</button>
      <button type="button" className={css.drawerOp} onClick={() => { act({ action: 'mute', enabled: !room.muted }) }}>
        {room.muted ? '关闭免打扰' : '开启免打扰'}</button>
      {confirm !== undefined && <button type="button" className={css.drawerOpWarnOn} onClick={() => {
        const kind = confirm.kind
        if (kind === 'transfer' && confirm.person) act({ action: 'transfer', user_id: confirm.person.id })
        else if (kind === 'remove' && confirm.person) act({ action: 'remove_member', user_id: confirm.person.id })
        else if (kind === 'dissolve' || kind === 'quit') act({ action: kind })
      }}>{confirmLabel(confirm.kind, confirm.person)}</button>}
      {confirm === undefined && room.kind === 'group' && !isOwner
        && <button type="button" className={css.drawerOp} onClick={() => { setConfirm({ kind: 'quit' }) }}>退出群聊</button>}
      {confirm === undefined && isOwner
        && <button type="button" className={css.drawerOpWarn} onClick={() => { setConfirm({ kind: 'dissolve' }) }}>解散群聊</button>}
    </div>
    {menu !== undefined && <MemberMenu person={menu.person} x={menu.x} y={menu.y}
      onAdmin={pickAdmin} onTransfer={pickTransfer} onRemove={pickRemove} onClose={closeMenu} />}
  </aside>
}

/** 群主点击成员弹出的操作菜单：设为管理员、转让群主与移出群聊。 */
function MemberMenu(props: {
  readonly person: Person
  readonly x: number
  readonly y: number
  readonly onAdmin: () => void
  readonly onTransfer: () => void
  readonly onRemove: () => void
  readonly onClose: () => void
}) {
  return <>
    <div className={css.menuBackdrop} onClick={props.onClose}
      onContextMenu={(e) => { e.preventDefault(); props.onClose() }} />
    <div className={css.menu} role="menu" aria-label={`操作成员 ${props.person.name}`}
      style={{ left: props.x, top: props.y }}>
      <button type="button" role="menuitem" className={css.menuItem}
        onClick={props.onAdmin}>设为群管理员</button>
      <button type="button" role="menuitem" className={css.menuItem}
        onClick={props.onTransfer}>转让群主给 TA</button>
      <button type="button" role="menuitem" className={`${css.menuItem} ${css.menuItemDanger}`}
        onClick={props.onRemove}>移出群聊</button>
    </div>
  </>
}
