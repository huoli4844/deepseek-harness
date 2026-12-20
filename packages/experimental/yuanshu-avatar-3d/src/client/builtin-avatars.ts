/** 内置形象清单：打包资源 URL 与展示元数据；设置分区与浮层共用，保证两处口径一致。 */
import avatarBuiltinFemaleClassicUrl from './assets/avatar-builtin-female-classic.png'
import avatarBuiltinFemaleProUrl from './assets/avatar-builtin-female-pro.png'
import avatarBuiltinMaleCartoonUrl from './assets/avatar-builtin-male-cartoon.png'
import avatarBuiltinMaleRealisticUrl from './assets/avatar-builtin-male-realistic.png'
import { BUILTIN_AVATAR_IDS, type BuiltinAvatarId } from './avatar-model.ts'
import type { Avatar3dLocaleKey } from './locales.ts'

/** 单个内置形象：稳定 id、展示名文案键与打包资源 URL（2D 立绘，透明背景）。 */
export interface BuiltinAvatar {
  readonly id: BuiltinAvatarId
  readonly labelKey: Avatar3dLocaleKey
  readonly url: string
}

/** 四款内置形象：专属女士、卡通男士、写实男士、通用样例。 */
export const BUILTIN_AVATARS: readonly BuiltinAvatar[] = [
  { id: 'female-pro', labelKey: 'appearance.avatar.femalePro', url: avatarBuiltinFemaleProUrl },
  { id: 'male-cartoon', labelKey: 'appearance.avatar.maleCartoon', url: avatarBuiltinMaleCartoonUrl },
  { id: 'male-realistic', labelKey: 'appearance.avatar.maleRealistic', url: avatarBuiltinMaleRealisticUrl },
  { id: 'female-classic', labelKey: 'appearance.avatar.femaleClassic', url: avatarBuiltinFemaleClassicUrl },
]

/** 按 id 查找内置形象；未知 id 返回 undefined，由容器回退默认形象。 */
export function findBuiltinAvatar(id: string): BuiltinAvatar | undefined {
  return BUILTIN_AVATARS.find(item => item.id === id)
}

/** 内置形象 id 的类型收窄：判断字符串是否为合法内置 id。 */
export function isBuiltinAvatarId(id: string): id is BuiltinAvatarId {
  return (BUILTIN_AVATAR_IDS as readonly string[]).includes(id)
}
