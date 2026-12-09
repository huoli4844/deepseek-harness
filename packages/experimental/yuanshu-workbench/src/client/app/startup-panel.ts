/** 登录入口偏好读取：只决定默认页面，不参与租户鉴权或权限判断。 */

/** 航宇租户登录偏好必须与当前数值租户标识一致，防止沿用上个租户的入口。 */
export function prefersHangyuPanel(storage: Pick<Storage, 'getItem'> = localStorage): boolean {
  const tenantId = storage.getItem('yuanshu-active-tenant')
  return tenantId !== null && /^[1-9]\d*$/u.test(tenantId)
    && storage.getItem('yuanshu-login-landing') === `${tenantId}:yuanshu-hangyu`
}
