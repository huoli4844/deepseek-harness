/**
 * 公共中心 Harness 面板注册：我的工作。
 *
 * 组织架构与个人中心已拆分到基础分支的独立插件；本包只注册我的工作入口。
 */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type { MainPanelId } from '@deepseek-ai/dsh-client-ui-layout/client'
import type { SidebarPanelIconOwnerProps } from '@deepseek-ai/dsh-client-ui-sidebar/client'
import { IconLayersOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { createElement, useSyncExternalStore, type ReactElement } from 'react'
import { fetchTodoSnapshot, isHangyuTenant } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { requestMyWorkTab } from './my-work-tab.ts'
import type { MyWorkPanelId } from './my-work-model.ts'
import { MyWorkPanel } from './MyWorkPanel.tsx'

/** 注册主面板与侧栏入口所需服务。 */
export const inject = ['slots', 'layout']

/** 我的工作侧栏图标。 */
function MyWorkIcon(props: SidebarPanelIconOwnerProps) {
  return createElement(IconLayersOutlineRegular, { size: props.size })
}

/** 注册单个一级主面板与对应侧栏入口，卸载时由 Cordis 释放。 */
function registerPanel(
  ctx: Context,
  panel: {
    readonly id: MainPanelId
    readonly order: number
    readonly label: string
    readonly Icon: (props: SidebarPanelIconOwnerProps) => ReactElement
    readonly component: () => ReactElement
  },
): void {
  ctx.effect(function* () {
    yield ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: panel.id }, panel.component))
    yield ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
      name: 'sidebar.panellist',
      id: panel.id,
      order: panel.order,
      label: () => panel.label,
    }, panel.Icon))
  })
}

/**
 * 注册我的工作一级面板及侧栏入口。
 * @param ctx - 提供插槽与布局导航服务的客户端上下文。
 */
export function apply(ctx: Context): void {
  if (isHangyuTenant()) return
  const myWorkId = 'yuanshu-my-work' as MainPanelId
  const openPanel = (panelId: string): boolean => {
    try {
      ctx.layout.selectPanel(panelId as MainPanelId)
      return true
    } catch (error) {
      // 目标工作台未在当前租户注册时由页面显示说明，不中断当前页面。
      console.warn('[yuanshu] public center open workbench failed', error instanceof Error ? error.name : 'unknown error')
      return false
    }
  }
  // 主面板注册表反映当前员工已生效的工作台插件；订阅变化以便租户插件晚挂载后重新评估。
  let mainPanels: readonly string[] = []
  const readMainPanels = (): readonly string[] => {
    const keys = ctx.slots.entries('main').flatMap((entry) => {
      const key = entry.options.key
      return key === undefined ? [] : [key]
    })
    return keys.length === mainPanels.length && keys.every((key, index) => key === mainPanels[index])
      ? mainPanels
      : (mainPanels = keys)
  }
  const subscribeMainPanels = (listener: () => void): (() => void) => ctx.slots.subscribe('main', listener)
  const MyWork = () => {
    const availablePanels = useSyncExternalStore(subscribeMainPanels, readMainPanels, readMainPanels)
    return createElement(MyWorkPanel, {
      contributionService: ctx.get('yuanshuMyWorkContributions'),
      availablePanels,
      onOpenPanel: openPanel,
      onOpenWorkbench: (panelId: MyWorkPanelId) => openPanel(panelId),
    })
  }
  registerPanel(ctx, {
    id: myWorkId,
    order: 13,
    label: '我的工作',
    Icon: MyWorkIcon,
    component: MyWork,
  })
  // 数字人待办提醒读取既有待办快照，点击后打开我的工作并切到待办汇总页签。
  ctx.inject(['yuanshuAssistant'], (scope) => {
    const source = scope.yuanshuAssistant.reminders.source
    scope.effect(() => {
      source.set({
        read: fetchTodoSnapshot,
        open: () => {
          ctx.layout.selectPanel(myWorkId)
          requestMyWorkTab('workbench')
        },
      })
      return () => { source.set(undefined) }
    })
  })
}
