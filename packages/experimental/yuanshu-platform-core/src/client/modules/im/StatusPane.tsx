/** 面板各级状态展示：加载、失败、租户未启用、空列表与未选会话，纯组件不持有状态。 */
import { Button, IconNewChatOutlineRegular, IconRefreshOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import css from './chat.module.css'

export type PaneState = 'loading' | 'error' | 'disabled' | 'empty' | 'none' | 'pick'

interface Props {
  readonly variant: PaneState
  /** 当前员工是否具备管理员身份；决定未启用态是否给出启用按钮。 */
  readonly admin?: boolean | undefined
  readonly busy?: boolean | undefined
  readonly onCreate?: (() => void) | undefined
  readonly onEnable?: (() => void) | undefined
  readonly onRetry?: (() => void) | undefined
}

const TEXTS: Readonly<Record<PaneState, { title: string; hint: string }>> = {
  loading: { title: '正在加载会话…', hint: '正在连接聊天服务' },
  error: { title: '暂时无法同步', hint: '请检查登录状态和聊天权限，稍后重试' },
  disabled: { title: '聊天功能未开启', hint: '本租户尚未启用即时聊天，请联系管理员开启' },
  empty: { title: '暂无会话', hint: '从通讯录发起第一条私聊，或创建一个群聊' },
  none: { title: '选择一个会话', hint: '在左侧选择会话后即可开始沟通' },
  pick: { title: '选择一位联系人', hint: '在左侧通讯录中选择员工查看资料并发起私聊' },
}

/**
 * 渲染面板状态页；管理员在未启用态可直接开启聊天。
 * @param props - 状态类型与可选动作。
 * @returns 状态页节点。
 */
export function StatusPane(props: Props) {
  const text = TEXTS[props.variant]
  return <div className={css.pane} role="status">
    <span className={css.paneIcon} aria-hidden>
      {props.variant === 'error'
        ? <IconRefreshOutlineRegular size={22} />
        : <IconNewChatOutlineRegular size={22} />}
    </span>
    <b className={css.paneTitle}>{text.title}</b>
    <span className={css.paneHint}>{text.hint}</span>
    {props.variant === 'disabled' && props.admin === true && <Button variant="primary" size="sm"
      disabled={props.busy === true} onClick={props.onEnable}>
      {props.busy === true ? '开启中…' : '启用本租户聊天'}</Button>}
    {props.variant === 'error' && <Button variant="outline" size="sm" onClick={props.onRetry}>重试</Button>}
    {props.variant === 'empty' && <Button variant="primary" size="sm" onClick={props.onCreate}>
      <IconNewChatOutlineRegular size={14} />发起聊天</Button>}
  </div>
}
