/** 当前工作台导航桥容器：发布可见菜单、接收请求、核验编辑状态并回报实际结果。 */
import { useEffect, useRef, useState } from 'react'
import type { NavigationCommand, NavigationTarget } from '../../navigation/model.ts'
import { createCredentialGuard } from '../modules/business-forms/source.ts'
import { navigationProject, navigationRequest, parseNavigationCommand } from './source.ts'
import type { ProjectCardData } from '../modules/platform-home/ProjectCardList.tsx'

/** 项目页只有应用定位后才返回成功。 */
export interface ProjectNavigation {
  readonly session: string
  readonly id: string
  readonly tab?: string | undefined
  readonly project?: ProjectCardData | undefined
  readonly complete: () => void
}

/** 有可见弹窗或编辑表单时保守停止，避免丢弃员工输入。 */
export function navigationBlocked(): boolean {
  return Array.from(document.querySelectorAll<HTMLElement>('[role="dialog"], [role="alertdialog"], [data-unsaved-changes="true"], [data-workbench-content] form:has(textarea)'))
    .some(element => element.getClientRects().length > 0)
}

/** 导航本身不触发写入，身份变化或卸载会终止轮询和项目定位。 */
export function useWorkbenchNavigation(session: string | undefined, targets: readonly NavigationTarget[],
  current: string, open: (target: string) => void, externalCurrent?: (target: string) => boolean) {
  const inputs = useRef({ targets, current, open, externalCurrent }); inputs.current = { targets, current, open, externalCurrent }
  const [projectTarget, setProjectTarget] = useState<ProjectNavigation>()
  useEffect(() => {
    if (!session) return
    const controller = new AbortController(), same = createCredentialGuard()
    const cancelled = () => controller.signal.aborted
    let timer: ReturnType<typeof setTimeout> | undefined
    let published = '', publishedAt = 0, busy = false
    const handled = new Set<string>()
    const receipt = async (command: NavigationCommand, state: 'completed' | 'blocked' | 'failed', message: string) => {
      await navigationRequest(session, 'receipt', controller.signal, { id: command.id, state, message })
    }
    const perform = async (command: NavigationCommand) => {
      if (handled.has(command.id) || busy) return
      handled.add(command.id); busy = true
      try {
        const target = inputs.current.targets.find(item => item.id === command.target)
        if (!target || (command.tab && !target.tabs?.some(tab => tab.id === command.tab))) throw new Error('目标页面当前不可访问')
        if (navigationBlocked()) { await receipt(command, 'blocked', '请先保存或关闭当前表单，再请求跳转'); return }
        const project = command.projectCode ? await navigationProject(command.projectCode, controller.signal) : undefined
        if (!same() || controller.signal.aborted) return
        if (navigationBlocked()) { await receipt(command, 'blocked', '当前正在编辑，请先处理表单'); return }
        if (command.target === 'project-operations') {
          setProjectTarget({ session, id: command.id, tab: command.tab, project, complete: () => {
            if (!controller.signal.aborted && same()) void receipt(command, 'completed', `已打开${target.title}`).catch(() => {})
          } })
        } else setProjectTarget(undefined)
        inputs.current.open(command.target)
        if (command.target !== 'project-operations') {
          const deadline = Date.now() + 2000
          while (!cancelled() && inputs.current.current !== command.target
            && !inputs.current.externalCurrent?.(command.target) && Date.now() < deadline) {
            await new Promise(resolve => setTimeout(resolve, 30))
          }
          if (cancelled()) return
          if (inputs.current.current !== command.target && !inputs.current.externalCurrent?.(command.target)) {
            throw new Error('页面未完成切换，请重试')
          }
          await receipt(command, 'completed', `已打开${target.title}`)
        }
      } catch (error) {
        if (!controller.signal.aborted) await receipt(command, 'failed', error instanceof Error ? error.message : '跳转失败').catch(() => {})
      } finally { busy = false }
    }
    const poll = async () => {
      if (!same() || controller.signal.aborted) return
      try {
        const snapshot = { current: inputs.current.current, targets: inputs.current.targets, blocked: navigationBlocked() }
        const text = JSON.stringify(snapshot)
        if (text !== published || Date.now() - publishedAt > 20_000) {
          await navigationRequest(session, 'snapshot', controller.signal, snapshot)
          published = text; publishedAt = Date.now()
        }
        const command = parseNavigationCommand(await navigationRequest(session, 'pending', controller.signal))
        if (command) await perform(command)
      } catch { /* 登录续租或宿主未就绪时等待下次轮询，不影响正常使用工作台。 */ }
      if (!cancelled()) timer = setTimeout(() => { void poll() }, 1000)
    }
    void poll()
    return () => { controller.abort(); clearTimeout(timer) }
  }, [session])
  return projectTarget?.session === session ? projectTarget : undefined
}
