/** 个人资料容器：仅传递身份模型，不请求权限目录。 */
import { ProfileScreen, type IdentityT } from './components/ProfileScreen.tsx'
import type { IdentityViewModel } from './model.ts'

/** 将当前登录用户的身份资料交给展示层。 */
export function ProfileContainer({ model, t }: { readonly model: IdentityViewModel; readonly t: IdentityT }) {
  return <ProfileScreen model={model} t={t} />
}
