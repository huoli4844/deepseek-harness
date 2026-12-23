/** 个人配置数据层：只访问宿主代理、按账号缓存未完成修改，异步操作受登录凭证守卫保护。 */
import { sameRefreshedAccess } from '../../token-refresh.ts'
import type { PersonalConfiguration } from './model.ts'
import { parseConfiguration, stableConfiguration } from './viewmodel.ts'
const base = '/yuanshu-workbench/personal-config'
export const configurationName = 'yuanshu-workbench-v1'

/**
 * 读取宿主当前本机日志文件夹地址，写入个人配置保存。
 * @param signal - 页面生命周期中止信号。
 * @returns 日志目录绝对路径；宿主未启用日志或读取失败时返回 undefined。
 */
export async function fetchLogDirectory(signal: AbortSignal): Promise<string | undefined> {
  const token = localStorage.getItem('workbench-client-token') ?? ''
  const tenant = localStorage.getItem('yuanshu-active-tenant') ?? ''
  const response = await fetch('/yuanshu-workbench/logs/info', {
    signal,
    headers: {
      authorization: `Bearer ${token}`,
      'X-Active-Tenant': tenant,
      accept: 'application/json',
    },
  })
  if (!response.ok) return undefined
  const body: unknown = await response.json()
  const directory: unknown = typeof body === 'object' && body !== null ? Reflect.get(body, 'directory') : undefined
  return typeof directory === 'string' && directory.length > 0 && directory.length <= 4096 ? directory : undefined
}

/** 为本次同步固定凭据，账号切换后禁止继续提交旧账号内容。 */
export function configurationSource(account: string, signal: AbortSignal) {
  const token = localStorage.getItem('workbench-client-token'), tenant = localStorage.getItem('yuanshu-active-tenant')
  const key = `yuanshu-personal-config-pending:${account}`
  const same = () => sameRefreshedAccess(token, localStorage.getItem('workbench-client-token'))
    && tenant === localStorage.getItem('yuanshu-active-tenant')
  async function request(path: string, method = 'GET', config?: PersonalConfiguration): Promise<unknown> {
    signal.throwIfAborted()
    if (!token || !tenant || !same()) throw new Error('登录身份已变化，请重新打开工作台')
    const response = await fetch(base + path, { method, signal, headers: {
      authorization: `Bearer ${localStorage.getItem('workbench-client-token')}`, 'X-Active-Tenant': tenant, 'content-type': 'application/json',
    }, ...(config ? { body: JSON.stringify({ name: configurationName, config }) } : {}) })
    const body: unknown = await response.json()
    signal.throwIfAborted()
    if (!same()) throw new Error('登录身份已变化，请重新打开工作台')
    const code: unknown = body && typeof body === 'object' ? Reflect.get(body, 'code') : undefined
    if (!response.ok || typeof body !== 'object' || body === null
      || (code !== 0 && code !== 200 && code !== 201)) throw new Error(`个人配置${method === 'GET' ? '读取' : '保存'}失败，请重试`)
    return Reflect.get(body, 'data')
  }
  return {
    same,
    async load(): Promise<{ id?: string; config?: PersonalConfiguration }> {
      let page = 1, foundId: string | undefined
      for (;;) {
        const data = await request(`?page=${page}`)
        const list: unknown = data && typeof data === 'object' ? Reflect.get(data, 'list') : undefined
        const total: unknown = data && typeof data === 'object' ? Reflect.get(data, 'total') : undefined
        if (!Array.isArray(list) || typeof total !== 'number') throw new Error('个人配置列表格式不正确')
        const matches = list.filter(row => row && typeof row === 'object' && Reflect.get(row, 'name') === configurationName)
        if (matches.length > 1 || (foundId && matches.length)) throw new Error('发现多份同名个人配置，请先核对云端记录')
        if (matches[0]) {
          foundId = String(Reflect.get(matches[0], 'id'))
          if (!/^[1-9]\d*$/u.test(foundId)) throw new Error('个人配置标识无效')
        }
        if (page * 100 >= total) break
        if (!list.length || page >= 10000) throw new Error('个人配置列表未完整读取')
        page++
      }
      if (!foundId) return {}
      const record = await request(`?id=${foundId}`)
      const config = parseConfiguration(record && typeof record === 'object' ? Reflect.get(record, 'config') : undefined)
      if (!config) throw new Error('云端个人配置版本或格式不支持，未覆盖本地设置')
      return { id: foundId, config }
    },
    async save(id: string | undefined, config: PersonalConfiguration): Promise<string> {
      const record = await request(id ? `?id=${id}` : '', id ? 'PUT' : 'POST', config)
      if (!record || typeof record !== 'object' || Reflect.get(record, 'name') !== configurationName) throw new Error('未取得有效保存回执')
      const savedId = String(Reflect.get(record, 'id'))
      const saved = parseConfiguration(Reflect.get(record, 'config'))
      if (!/^[1-9]\d*$/u.test(savedId) || !saved || stableConfiguration(saved) !== stableConfiguration(config)) {
        throw new Error('保存回执与提交配置不一致，请核对后重试')
      }
      return savedId
    },
    pending(): PersonalConfiguration | undefined {
      try { return parseConfiguration(JSON.parse(localStorage.getItem(key) ?? 'null')) } catch { return undefined }
    },
    cache(value: PersonalConfiguration | undefined) {
      if (!same()) return
      if (value) localStorage.setItem(key, JSON.stringify(value))
      else localStorage.removeItem(key)
    },
  }
}
