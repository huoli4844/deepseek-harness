/** 工作台加载后通知宿主按当前登录租户挂载插件目录；没有登录信息时释放。 */
import { HANGYU_TENANT_MARKER_KEY, isHangyuTenant } from './app/startup-panel.ts'

const ACTIVATE = '/yuanshu-tenant/activate'
const DEACTIVATE = '/yuanshu-tenant/deactivate'
const TENANT_ID = /^[A-Za-z0-9_-]{1,64}$/u
const HANGYU_PLUGIN_ENTRY = /^dsh-yuanshu-hangyu(?:-|$)/u

function syncHangyuMarker(tenant: string, entries: readonly unknown[]): void {
  const before = isHangyuTenant()
  if (entries.some(entry => typeof entry === 'string' && HANGYU_PLUGIN_ENTRY.test(entry))) {
    localStorage.setItem(HANGYU_TENANT_MARKER_KEY, tenant)
  } else if (localStorage.getItem(HANGYU_TENANT_MARKER_KEY) !== null) {
    localStorage.removeItem(HANGYU_TENANT_MARKER_KEY)
  }
  if (before !== isHangyuTenant() && typeof window !== 'undefined') window.location.reload()
}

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
    }).then(async (response) => {
      if (!response.ok) return
      const data: unknown = await response.json().catch(() => null)
      const envelope = data !== null && typeof data === 'object' ? data as Record<string, unknown> : undefined
      const payload = envelope && typeof envelope.data === 'object' && envelope.data !== null
        ? envelope.data as Record<string, unknown> : undefined
      if (Array.isArray(payload?.entries)) syncHangyuMarker(tenant, payload.entries)
    }).catch((_error: unknown) => { /* 激活失败时继续使用基础插件，界面不阻塞 */ })
    return
  }
  const before = isHangyuTenant()
  if (localStorage.getItem(HANGYU_TENANT_MARKER_KEY) !== null) localStorage.removeItem(HANGYU_TENANT_MARKER_KEY)
  if (before !== isHangyuTenant() && typeof window !== 'undefined') window.location.reload()
  void fetchImpl(DEACTIVATE, { method: 'POST' })
    .catch((_error: unknown) => { /* 释放失败不影响未登录界面 */ })
}
