/** 验证登录账号或租户变化时工作台重新加载，静默刷新与释放后不再误触发。 */
import { describe, expect, it, vi } from 'vitest'
import { recordRefreshedAccess } from '@deepseek-ai/dsh-yuanshu-doclib/client'
import {
  accessChanged,
  createAccountChangeWatch,
  type AccountAccessSnapshot,
  type AccountChangeEnvironment,
} from '../src/client/account-change-watch.ts'

function setup(initial: AccountAccessSnapshot) {
  let current = initial
  const reload = vi.fn()
  const storage = new Set<() => void>()
  const resume = new Set<() => void>()
  const timers = new Set<() => void>()
  const stopInterval = vi.fn()
  const environment: AccountChangeEnvironment = {
    readAccess: () => current,
    reload,
    listenStorage: (listener) => { storage.add(listener); return () => { storage.delete(listener) } },
    listenResume: (listener) => { resume.add(listener); return () => { resume.delete(listener) } },
    startInterval: (listener) => { timers.add(listener); return () => { timers.delete(listener); stopInterval() } },
  }
  const dispose = createAccountChangeWatch(environment)
  const fire = (listeners: Set<() => void>): void => {
    for (const listener of [...listeners]) listener()
  }
  return {
    change: (next: AccountAccessSnapshot) => { current = next },
    storageChanged: () => { fire(storage) },
    resumed: () => { fire(resume) },
    tick: () => { fire(timers) },
    listeners: { storage, resume, timers },
    reload,
    dispose,
    stopInterval,
  }
}

describe('登录账号变化监听', () => {
  it('切换账号后重新加载一次并释放监听与定时器', () => {
    const watch = setup({ token: 'account-a', tenant: '1' })
    watch.change({ token: 'account-b', tenant: '1' })
    watch.storageChanged()
    expect(watch.reload).toHaveBeenCalledOnce()
    expect(watch.listeners.storage.size).toBe(0)
    expect(watch.listeners.resume.size).toBe(0)
    expect(watch.listeners.timers.size).toBe(0)
    expect(watch.stopInterval).toHaveBeenCalledOnce()
    watch.storageChanged()
    watch.tick()
    expect(watch.reload).toHaveBeenCalledOnce()
  })

  it('切换租户时即使令牌不变也重新加载', () => {
    const watch = setup({ token: 'account-a', tenant: '1' })
    watch.change({ token: 'account-a', tenant: '2' })
    watch.resumed()
    expect(watch.reload).toHaveBeenCalledOnce()
  })

  it('静默刷新轮换的令牌不触发重新加载', () => {
    const watch = setup({ token: 'refresh-a', tenant: '1' })
    recordRefreshedAccess('refresh-a', 'refresh-b')
    watch.change({ token: 'refresh-b', tenant: '1' })
    watch.storageChanged()
    watch.resumed()
    watch.tick()
    expect(watch.reload).not.toHaveBeenCalled()
    watch.change({ token: 'account-c', tenant: '1' })
    watch.tick()
    expect(watch.reload).toHaveBeenCalledOnce()
  })

  it('退出登录清空令牌时重新加载', () => {
    const watch = setup({ token: 'account-a', tenant: '1' })
    watch.change({ token: null, tenant: '1' })
    watch.storageChanged()
    expect(watch.reload).toHaveBeenCalledOnce()
  })

  it('释放后凭证变化不再触发重新加载', () => {
    const watch = setup({ token: 'account-a', tenant: '1' })
    watch.dispose()
    watch.change({ token: null, tenant: null })
    watch.storageChanged()
    watch.resumed()
    watch.tick()
    expect(watch.reload).not.toHaveBeenCalled()
    expect(watch.stopInterval).toHaveBeenCalledOnce()
  })

  it('仅将租户变化、退出登录和真实换号判为变化', () => {
    expect(accessChanged({ token: 'a', tenant: '1' }, { token: 'a', tenant: '1' })).toBe(false)
    expect(accessChanged({ token: 'a', tenant: '1' }, { token: 'a', tenant: '2' })).toBe(true)
    expect(accessChanged({ token: 'a', tenant: '1' }, { token: null, tenant: '1' })).toBe(true)
    expect(accessChanged({ token: 'a', tenant: '1' }, { token: 'b', tenant: '1' })).toBe(true)
  })
})
