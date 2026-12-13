/** 组织树人员头像：使用接口图片，加载失败时显示姓名首字；不请求业务数据。 */
import { useState } from 'react'
import type { OrganizationMember } from './organization-model.ts'
import css from './organization.module.css'

/** 渲染人员树节点内的小头像。 */
export function OrganizationMemberAvatar({ member }: { readonly member: OrganizationMember }) {
  const [failed, setFailed] = useState(false)
  const name = member.nickname || member.username
  return <span className={css.memberAvatar} aria-hidden="true">
    {member.avatarUrl !== undefined && !failed
      ? <img src={member.avatarUrl} alt="" referrerPolicy="no-referrer"
        onError={() => { setFailed(true) }} />
      : <span>{name.slice(0, 1)}</span>}
  </span>
}
