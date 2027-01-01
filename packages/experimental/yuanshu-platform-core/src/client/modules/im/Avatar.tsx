/** 会话与成员头像：有可用头像地址时显示图片（加载失败回退首字），否则用名称首字标识，样式跟随宿主主题。 */
import { useState } from 'react'
import css from './chat.module.css'

/** 只接受可用于头像图片的地址，忽略其他字符串；规则与组织模块一致。 */
export function avatarUrl(value: string | undefined): string {
  const url = (value ?? '').trim()
  return /^(?:https?:\/\/|data:image\/|\/)/u.test(url) ? url : ''
}

/**
 * 渲染头像：优先图片地址，图片加载失败或无地址时回退为首字。
 * @param props.name - 会话或成员名称，首字回退用。
 * @param props.src - 头像图片地址，缺省或空串表示不显示图片。
 * @returns 头像节点。
 */
export function Avatar(props: { readonly name: string; readonly src?: string | undefined }) {
  const [failed, setFailed] = useState(false)
  const url = avatarUrl(props.src)
  if (url !== '' && !failed) {
    return <span className={css.avatar} aria-hidden>
      <img className={css.avatarImg} src={url} alt="" onError={() => { setFailed(true) }} />
    </span>
  }
  return <span className={css.avatar} aria-hidden>{props.name.trim().slice(0, 1) || '？'}</span>
}
