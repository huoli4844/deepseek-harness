/** 通讯录页签展示：搜索与部门分组的联系人列表，点选查看资料卡，纯组件不持有状态。 */
import type { Person } from './model.ts'
import { Avatar } from './Avatar.tsx'
import { filterPeople, groupDirectory } from './viewmodel.ts'
import css from './chat.module.css'

interface Props {
  /** 已从聊天通讯录接口拉取的员工。 */
  readonly directory: readonly Person[]
  readonly keyword: string
  /** 首次加载通讯录的进行中标记。 */
  readonly loading: boolean
  readonly selectedId?: number | undefined
  readonly onKeyword: (value: string) => void
  readonly onSelect: (person: Person) => void
  readonly onRetry: () => void
}

/**
 * 渲染通讯录页签；按部门分组，与「发起聊天」弹窗共用分组口径。
 * @param props - 通讯录数据与回调。
 * @returns 通讯录节点。
 */
export function ContactsPane(props: Props) {
  const groups = groupDirectory(filterPeople(props.directory, props.keyword))
  return <div className={css.list}>
    <div className={css.listTop}>
      <input className={css.search} type="search" placeholder="搜索姓名、部门、岗位" aria-label="搜索通讯录"
        value={props.keyword} onChange={(e) => { props.onKeyword(e.target.value) }} />
    </div>
    <div className={css.listScroll}>
      {props.directory.length === 0 && (props.loading
        ? <p className={css.listEmpty} role="status">正在加载通讯录…</p>
        : <p className={css.listEmpty} role="status">通讯录暂不可用
          <button type="button" className={css.linkBtn} onClick={props.onRetry}>重试</button></p>)}
      {props.directory.length > 0 && groups.length === 0
        && <p className={css.listEmpty} role="status">没有匹配的员工</p>}
      {groups.map(group => <div key={group.department}>
        <p className={css.groupLabel}>{group.department}</p>
        {group.people.map(person => <button key={person.id} type="button"
          className={props.selectedId === person.id ? css.personOn : css.personRow}
          onClick={() => { props.onSelect(person) }}>
          <Avatar name={person.name} src={person.avatar} />
          <span className={css.memberText}><b>{person.name}</b>
            <small>{person.position === '' ? person.department : person.position}</small></span>
        </button>)}
      </div>)}
    </div>
  </div>
}
