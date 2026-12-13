/** 本机菜单展示开关：默认按岗位过滤，持久化不保存身份与后台权限，不依赖服务端。 */
import { useState } from 'react'
const key = 'yuanshu-role-menu-enforced'
/** 缺省或配置异常时保持限制，测试期间只有显式关闭才显示全部菜单。 */
export function useMenuPermissions() {
  const [enforced, setEnforced] = useState(() => {
    try { return localStorage.getItem(key) !== 'false' } catch { return true }
  })
  const update = (value: boolean) => {
    setEnforced(value)
    try { localStorage.setItem(key, String(value)) } catch { /* 存储受限时保持当前会话设置。 */ }
  }
  return { enforced, update }
}
