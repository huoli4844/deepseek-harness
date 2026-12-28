/** 资料中心独立插件入口：注册 Harness 内容区与侧栏，复用现有文件能力，不依赖工作台页面。 */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import type {} from '@deepseek-ai/dsh-client-ui-layout/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type {} from '@deepseek-ai/dsh-client-ui-sidebar/client'
import type {} from '@deepseek-ai/dsh-client-ui-file-actions/client'
import type {} from '@deepseek-ai/dsh-client-ui-file-drag/client'
import type {} from '@deepseek-ai/dsh-client-ui-workspace/client'
import type { MainPanelId } from '@deepseek-ai/dsh-client-ui-layout/client'
import type { SidebarPanelIconOwnerProps } from '@deepseek-ai/dsh-client-ui-sidebar/client'
import { IconFolderOpenRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { createElement } from 'react'
import { DoclibWorkbench } from './DoclibWorkbench.tsx'
import { OutputSyncMount } from './drive/use-output-sync.ts'
import { en, zh } from './locales.ts'
import ontology from './ontology/default-model.json'

/** 正式随包 OWL 索引中的流程总数，与资料中心流程树共用数据。 */
export const ontologyFlowCount = ontology.flows.length

export { DoclibWorkbench, OutputSyncMount, en, zh }
export { ProjectTemplateBrowser } from './templates/ProjectTemplateBrowser.tsx'
export type { StageTemplateDraft, TemplateProject } from './templates/model.ts'
export type { DoclibPanelProps } from './DoclibWorkbench.tsx'

declare module '@deepseek-ai/dsh-client-ui-slots/client' {
  interface LocaleNamespaceMap {
    /** 资料中心独立拥有文案注册，工作台无需重复提供。 */
    'yuanshu.doclib': keyof typeof en
  }
}

/** 独立面板依赖原生工作区和文件服务，不要求元枢工作台启用。 */
export const inject = ['slots', 'locale', 'layout', 'sessions', 'workspaces',
  'remote', 'remote.desktopFiles', 'remote.workspaceFiles']

function DoclibIcon(props: SidebarPanelIconOwnerProps) {
  return createElement(IconFolderOpenRegular, { size: props.size })
}

/** 注册独立页面及单一同步挂载点；卸载插件时由 Cordis 释放。 */
export function apply(ctx: Context): void {
  const id = 'yuanshu-doclib' as MainPanelId
  ctx.effect(() => ctx.locale.register('yuanshu.doclib', { en, zh }), '资料中心文案')
  const props = () => ({
    t: ctx.locale.bind('yuanshu.doclib'), sessions: ctx.sessions, remote: ctx.remote,
    workspaces: ctx.workspaces, fileActions: ctx.get('fileActions'), fileDrag: ctx.get('fileDrag')?.actions,
  })
  ctx.effect(function* () {
    yield ctx.slots.inject('main', () => ctx.slots.register({
      name: 'main', key: id, locale: 'yuanshu.doclib', inject: props,
    }, DoclibWorkbench))
    yield ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
      name: 'sidebar.panellist', id, order: 17, label: () => '资料中心',
    }, DoclibIcon))
    // 文件成果同步属于资料插件；切换主页面不重复创建监听。
    yield ctx.slots.inject('shell.overlay', () => ctx.slots.register({
      name: 'shell.overlay', id: 'yuanshu-doclib-output-sync', inject: props,
    }, OutputSyncMount))
  })
}

export { ChartView } from './charts/ChartView.tsx'
export type { ChartSpec } from './charts/model.ts'
export { WorkMethodsScreen } from './work-methods/WorkMethodsScreen.tsx'

export * from './charts/model.ts'
export * from './charts/viewmodel.ts'
export * from './procurement-chain/ProcurementChain.tsx'
export * from './procurement-chain/finance-flow.ts'
export * from './procurement-chain/procurement-chain-model.ts'
export * from './procurement-chain/development-flow.ts'
export * from './procurement-chain/procurement-flow.ts'
export * from './procurement-chain/quality-flow.ts'
export * from './procurement-chain/materials-flow.ts'
export * from './procurement-chain/admin-flow.ts'
export { recordRefreshedAccess, sameRefreshedAccess } from './access-identity.ts'
export * from './business-flow/source.ts'
export * from './business-flow/model.ts'
export * from './business-flow/viewmodel.ts'
export * from './business-flow/BusinessFlowScreen.tsx'
export * from './business-flow/role-flows.ts'
export * from './business-flow/RoleBusinessFlow.tsx'

export { BusinessA2uiChart, businessChartCatalog } from './charts/catalog.tsx'
