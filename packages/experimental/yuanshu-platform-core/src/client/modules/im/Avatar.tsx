/** 会话与成员头像：用名称首字标识，样式完全跟随宿主主题，不加载外部图片。 */
import css from './chat.module.css'

/**
 * 渲染首字头像；空名称回退为问号并保留占位语义。
 * @param props.name - 会话或成员名称。
 * @returns 头像节点。
 */
export function Avatar(props: { readonly name: string }) {
  return <span className={css.avatar} aria-hidden>{props.name.trim().slice(0, 1) || '？'}</span>
}
