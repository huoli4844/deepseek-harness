/** 项目管理 Harness 面板注册。 */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type { MainPanelId } from '@deepseek-ai/dsh-client-ui-layout/client'
import type { SidebarPanelIconOwnerProps } from '@deepseek-ai/dsh-client-ui-sidebar/client'
import { IconBranchOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { createElement } from 'react'
import { Panel } from './panel.tsx'
import { createProjectMyWorkContribution } from './modules/platform-home/project-my-work.ts'
import { isHangyuTenant } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
export const inject = ['slots', 'layout']
function Icon(props: SidebarPanelIconOwnerProps) { return createElement(IconBranchOutlineRegular, { size: props.size }) }
/**
 * 注册项目管理主面板与侧栏入口，并把项目助手请求接到工作台助手会话。
 * @param ctx - 面板注册所用 Cordis 上下文。
 */
export function apply(ctx: Context): void {
  if (isHangyuTenant()) return
  const id = 'yuanshu-project-management' as MainPanelId
  const ProjectPanel = () => createElement(Panel, {
    onAskAssistant: (prompt: string) => { ctx.get('yuanshuAssistant')?.request(prompt, 'project') },
  })
  ctx.effect(function* () {
    yield ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: id }, ProjectPanel))
    yield ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
      name: 'sidebar.panellist',
      id,
      order: 24,
      label: () => '项目工作台',
    }, Icon))
  })
  ctx.inject(['yuanshuMyWorkContributions'], (scope) => {
    scope.effect(() => scope.yuanshuMyWorkContributions.register({
      id: 'project-pending',
      title: '项目待办',
      placement: 'main',
      order: 25,
      items: createProjectMyWorkContribution(),
    }))
  })
}
