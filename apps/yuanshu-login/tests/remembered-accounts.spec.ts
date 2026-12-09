/** 账号记忆隔离、旧记录兼容与本地持久化，不发起登录请求。 */
import { expect, it } from 'vitest'
import { accountsForTenant, readAccountMemory, saveAccountMemory, updateAccountMemory } from '../src/api/remembered-accounts.ts'

function memoryStorage() {
  const data = new Map<string, string>()
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { data.set(key, value) },
    removeItem: (key: string) => { data.delete(key) },
  }
}

it('同一租户保留多个账号，切换租户只读取本租户最近使用的记录', () => {
  const storage = memoryStorage()
  let memory = readAccountMemory(storage)
  memory = updateAccountMemory(memory, 'tenant-a', 'first', true)
  memory = updateAccountMemory(memory, 'tenant-a', 'second', true)
  memory = updateAccountMemory(memory, 'tenant-b', 'third', true)
  expect(saveAccountMemory(storage, memory)).toBe(true)
  const restored = readAccountMemory(storage)
  expect(restored.lastTenant).toBe('tenant-b')
  expect(accountsForTenant(restored, 'tenant-a')).toEqual(['second', 'first'])
  expect(accountsForTenant(restored, 'tenant-b')).toEqual(['third'])
  expect(accountsForTenant(restored, 'unknown')).toEqual([])
  expect(accountsForTenant(updateAccountMemory(restored, 'tenant-a', 'second', false), 'tenant-a')).toEqual(['first'])
})

it('旧版只有用户名时兼容平台登录，后续保存的新租户不会覆盖旧账号', () => {
  const storage = memoryStorage()
  storage.setItem('yuanshu-login-account', 'legacy')
  const memory = updateAccountMemory(readAccountMemory(storage), 'tenant-a', 'member', true)
  saveAccountMemory(storage, memory)
  expect(accountsForTenant(readAccountMemory(storage), '')).toEqual(['legacy'])
  expect(accountsForTenant(readAccountMemory(storage), 'tenant-a')).toEqual(['member'])
  expect(storage.getItem('yuanshu-login-account')).toBeNull()
})
