/** 新建会话弹窗展示：通讯录多选，选一人走私聊、多人走建群，纯组件不持有状态。 */
import { Button, Modal } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { Person } from './model.ts'
import { Avatar } from './Avatar.tsx'
import { filterPeople, groupDirectory } from './viewmodel.ts'
import css from './chat.module.css'

interface Props {
  readonly open: boolean
  readonly directory: readonly Person[]
  readonly keyword: string
  readonly selected: readonly number[]
  readonly groupName: string
  readonly busy: boolean
  readonly error: string
  readonly onKeyword: (value: string) => void
  readonly onToggle: (id: number) => void
  readonly onGroupName: (value: string) => void
  readonly onSubmit: () => void
  readonly onClose: () => void
}

/**
 * 渲染发起聊天弹窗；提交语义由容器按选中人数决定。
 * @param props - 通讯录数据与表单回调。
 * @returns 弹窗节点。
 */
export function NewChatDialog(props: Props) {
  const visible = filterPeople(props.directory, props.keyword)
  const single = props.selected.length === 1
  const byId = new Map(props.directory.map(person => [person.id, person]))
  const picked = props.selected
    .map(id => byId.get(id))
    .filter((person): person is Person => person !== undefined)
  return <Modal open={props.open} onClose={props.onClose} title="发起聊天" closeLabel="关闭" maxWidth={680}
    footer={<>
      {props.error !== '' && <p className={css.dialogError} role="alert">{props.error}</p>}
      <Button variant="outline" onClick={props.onClose}>取消</Button>
      <Button variant="primary" disabled={props.busy || props.selected.length === 0} onClick={props.onSubmit}>
        {props.busy ? '处理中…' : single ? '发起私聊' : '创建群聊'}</Button>
    </>}>
    <div className={css.dialogBody}>
      <div className={css.dialogMain}>
        <div className={css.dialogSearch}>
          <svg className={css.dialogSearchIcon} width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden>
            <circle cx="10.5" cy="10.5" r="6.5" stroke="currentColor" strokeWidth="1.8" />
            <path d="M15.5 15.5L21 21" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
          <input className={css.dialogSearchInput} type="search" placeholder="搜索姓名、部门、岗位" aria-label="搜索通讯录"
            value={props.keyword} onChange={(e) => { props.onKeyword(e.target.value) }} />
        </div>
        <div className={css.dialogScroll}>
          {visible.length === 0 && <p className={css.listEmpty} role="status">没有匹配的员工</p>}
          {groupDirectory(visible).map(group => <div key={group.department} className={css.dialogGroup}>
            <p className={css.dialogGroupLabel}>{group.department}<span>{group.people.length} 人</span></p>
            {group.people.map((person) => {
              const checked = props.selected.includes(person.id)
              return <label key={person.id} className={checked ? css.personOn : css.personRow}>
                <input type="checkbox" className={css.personCheck} checked={checked}
                  onChange={() => { props.onToggle(person.id) }} />
                <Avatar name={person.name} src={person.avatar} />
                <span className={css.memberText}><b>{person.name}</b>
                  <small>{person.position === '' ? person.department : person.position}</small></span>
              </label>
            })}
          </div>)}
        </div>
      </div>
      <aside className={css.dialogAside}>
        <p className={css.asideTitle}>{props.selected.length === 0 ? '尚未选择' : single ? '将发起私聊' : `已选 ${props.selected.length} 人`}</p>
        {picked.length > 0 && <div className={css.asideChips} role="list" aria-label="已选员工">
          {picked.map(person => <span key={person.id} className={css.asideChip} role="listitem">
            <Avatar name={person.name} src={person.avatar} />
            <span className={css.asideChipName}>{person.name}</span>
            <button type="button" aria-label={`移除 ${person.name}`} onClick={() => { props.onToggle(person.id) }}>×</button>
          </span>)}
        </div>}
        {props.selected.length > 1 && <label className={css.groupNameField}>群聊名称
          <input type="text" placeholder="例如：12月生产对齐" aria-label="群聊名称" value={props.groupName}
            onChange={(e) => { props.onGroupName(e.target.value) }} /></label>}
        <p className={css.asideHint}>选 1 名员工直接打开私聊；选多人将创建群聊。部门群由平台按组织架构自动生成，无需手动创建。</p>
      </aside>
    </div>
  </Modal>
}
