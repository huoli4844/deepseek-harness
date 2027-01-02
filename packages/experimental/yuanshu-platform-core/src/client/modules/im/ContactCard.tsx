/** 联系人资料卡：大头像、部门岗位、管理员标识与一键发起私聊，纯组件不持有状态。 */
import { Button, IconNewChatOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { Person } from './model.ts'
import { Avatar } from './Avatar.tsx'
import css from './chat.module.css'

interface Props {
  readonly person: Person
  /** 私聊创建进行中标记，期间禁用按钮。 */
  readonly busy?: boolean | undefined
  readonly onMessage: () => void
}

/**
 * 渲染联系人资料卡；「发消息」由容器走私聊契约并跳回会话页签。
 * @param props - 联系人数据与回调。
 * @returns 资料卡节点。
 */
export function ContactCard(props: Props) {
  return <section className={css.card} aria-label={`查看 ${props.person.name} 的资料`}>
    <Avatar name={props.person.name} src={props.person.avatar} />
    <b className={css.cardName}>{props.person.name}</b>
    {props.person.admin && <span className={css.cardTag}>管理员</span>}
    <p className={css.cardMeta}>{props.person.department === '' ? '未分配部门' : props.person.department}
      {props.person.position !== '' && ` · ${props.person.position}`}</p>
    <Button variant="primary" size="sm" disabled={props.busy === true} onClick={props.onMessage}>
      <IconNewChatOutlineRegular size={14} />{props.busy === true ? '正在打开…' : '发消息'}</Button>
  </section>
}
