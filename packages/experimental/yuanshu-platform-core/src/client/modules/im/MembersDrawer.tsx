/** 成员抽屉展示：成员列表与会话管理操作，纯组件不持有状态。 */
import type { Person, Room } from './model.ts'
import { Avatar } from './Avatar.tsx'
import css from './chat.module.css'

interface Props {
  readonly room: Room
  readonly members: readonly Person[]
  readonly loading: boolean
  readonly confirming: boolean
  readonly onClose: () => void
  readonly onTogglePin: () => void
  readonly onToggleMute: () => void
  readonly onQuit: () => void
}

/**
 * 渲染右侧成员抽屉；退出群聊需两步确认，部门群不提供退出。
 * @param props - 成员数据与管理回调。
 * @returns 抽屉节点。
 */
export function MembersDrawer(props: Props) {
  const group = props.room.kind === 'group'
  return <aside className={css.drawer} aria-label="会话成员与管理">
    <header className={css.drawerHead}>
      <b>成员（{props.room.count}）</b>
      <button type="button" className={css.toolBtn} aria-label="收起成员面板" onClick={props.onClose}>✕</button>
    </header>
    <div className={css.memberScroll}>
      {props.loading && <p className={css.listEmpty} role="status">正在加载成员…</p>}
      {props.members.map(person => <div key={person.id} className={css.member}>
        <Avatar name={person.name} />
        <span className={css.memberText}>
          <b>{person.name}{person.id === props.room.owner_id && person.admin ? ' · 群主' : ''}</b>
          <small>{person.position === '' ? person.department : person.position}</small>
        </span>
      </div>)}
    </div>
    <div className={css.drawerOps}>
      <button type="button" className={css.drawerOp} onClick={props.onTogglePin}>
        {props.room.pinned ? '取消置顶' : '置顶会话'}</button>
      <button type="button" className={css.drawerOp} onClick={props.onToggleMute}>
        {props.room.muted ? '关闭免打扰' : '开启免打扰'}</button>
      {group && <button type="button" className={props.confirming ? css.drawerOpWarnOn : css.drawerOpWarn}
        onClick={props.onQuit}>
        {props.confirming ? '再点一次确认退出' : '退出群聊'}</button>}
    </div>
  </aside>
}
