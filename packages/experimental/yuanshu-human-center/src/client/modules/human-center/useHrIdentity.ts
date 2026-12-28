/** 人力工作台当前员工身份读取 hook：经同源员工访问上下文读取 userId，供个人待办归属匹配。 */
import { useEffect, useState } from 'react'
import { createAccessRead, type PersonalAccess } from '@deepseek-ai/dsh-yuanshu-platform-core/client'

/**
 * 读取当前登录员工身份状态；组件卸载时取消在途请求，读取器缺省走同源员工访问接口。
 * @param access - 可注入的身份读取器，测试使用固定桩。
 * @returns 当前员工身份状态。
 */
export function useHrIdentity(access?: (signal: AbortSignal) => Promise<PersonalAccess>): PersonalAccess {
  const [readAccess] = useState(() => access ?? createAccessRead(undefined, 'human access'))
  const [identity, setIdentity] = useState<PersonalAccess>({ state: 'loading' })
  useEffect(() => {
    const controller = new AbortController()
    void readAccess(controller.signal).then((state) => {
      if (!controller.signal.aborted) setIdentity(state)
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) console.warn('[yuanshu] human identity read failed', error)
    })
    return () => { controller.abort() }
  }, [readAccess])
  return identity
}
