/** 桌宠提醒容器：复用待办只读接口，页面不可见时不继续轮询。 */
import { useEffect, useState } from 'react'
import { fetchTodos } from '../modules/todos/todos-source.ts'
import { petReminder, type PetReminder } from './desktop-pet-reminders.ts'

/** 启用宠物后读取真实待办；读取失败时不显示误导性提醒。 */
export function useDesktopPetReminder(enabled: boolean): PetReminder | undefined {
  const [reminder, setReminder] = useState<PetReminder>()
  useEffect(() => {
    if (!enabled) return
    let active: AbortController | undefined
    const load = () => {
      if (document.visibilityState === 'hidden') return
      active?.abort()
      const request = new AbortController()
      active = request
      void fetchTodos(request.signal).then((items) => {
        if (!request.signal.aborted) setReminder(petReminder(items, Date.now()))
      }).catch(() => { if (!request.signal.aborted) setReminder(undefined) })
    }
    load()
    const timer = window.setInterval(load, 300_000)
    document.addEventListener('visibilitychange', load)
    return () => { active?.abort(); window.clearInterval(timer); document.removeEventListener('visibilitychange', load) }
  }, [enabled])
  return enabled ? reminder : undefined
}
