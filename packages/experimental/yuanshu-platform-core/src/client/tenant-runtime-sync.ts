/** 工作台加载后通知宿主按当前登录租户挂载插件目录；没有登录信息时释放。 */
const ACTIVATE = '/yuanshu-tenant/activate'
const DEACTIVATE = '/yuanshu-tenant/deactivate'
const TENANT_ID = /^[A-Za-z0-9_-]{1,64}$/u

/**
 * 按本机登录信息通知宿主激活或释放租户插件，不阻塞界面。
 * @param fetchImpl - 发送请求的同源 fetch，测试可替换。
 */
export function syncTenantRuntime(fetchImpl: typeof fetch = fetch): void {
  const tenant = localStorage.getItem('yuanshu-active-tenant') ?? ''
  const token = localStorage.getItem('workbench-client-token') ?? ''
  if (TENANT_ID.test(tenant) && token !== '') {
    void fetchImpl(ACTIVATE, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'X-Active-Tenant': tenant },
    }).catch((_error: unknown) => { /* 激活失败时继续使用基础插件，界面不阻塞 */ })
    return
  }
  void fetchImpl(DEACTIVATE, { method: 'POST' })
    .catch((_error: unknown) => { /* 释放失败不影响未登录界面 */ })
}
