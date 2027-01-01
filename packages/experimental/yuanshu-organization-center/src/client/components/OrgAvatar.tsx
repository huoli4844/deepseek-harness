/** 组织成员头像：有合法地址时显示图片（加载失败回退首字），否则显示名称首字。 */
import { useState } from 'react'
import { publicCenterCss as css } from '@deepseek-ai/dsh-yuanshu-platform-core/client'

/** 只接受可用于图片展示的地址，规则与平台其他头像组件一致。 */
function safeAvatarUrl(value: string | undefined): string {
  const url = (value ?? '').trim()
  return /^(?:https?:\/\/|data:image\/|\/)/u.test(url) ? url : ''
}

/**
 * 渲染组织成员头像。
 * @param props.name - 成员名称，首字回退用。
 * @param props.src - 头像地址，缺省或非法时不显示图片。
 * @param props.large - 详情头部使用的大尺寸样式。
 * @returns 头像节点。
 */
export function OrgAvatar(props: {
  readonly name: string
  readonly src?: string | undefined
  readonly large?: boolean
}) {
  const [failed, setFailed] = useState(false)
  const url = safeAvatarUrl(props.src)
  const base = props.large === true ? `${css.orgAvatar} ${css.orgAvatarLg}` : css.orgAvatar
  if (url !== '' && !failed) {
    return <span className={base} aria-hidden>
      <img src={url} alt="" onError={() => { setFailed(true) }} />
    </span>
  }
  return <span className={base} aria-hidden>{props.name.trim().slice(0, 1) || '？'}</span>
}
