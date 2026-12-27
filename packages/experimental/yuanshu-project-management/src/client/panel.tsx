/** 项目管理页面容器；渲染独立项目工作台并复用工作台已验证的数据源与详情组件。 */
import { workbenchChinese, type WorkbenchT } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { ProjectWorkbench } from './modules/platform-home/ProjectWorkbench.tsx'
const t: WorkbenchT = (key, params) => Object.entries(params ?? {}).reduce<string>((value, [name, item]) => value.replaceAll('{' + name + '}', String(item)), String(workbenchChinese[key]))

/**
 * 渲染项目工作台面板。
 * @param props - 由插件入口注入的项目助手回调。
 * @returns 项目工作台页面。
 */
export function Panel({ onAskAssistant }: { readonly onAskAssistant?: ((prompt: string) => void) | undefined }) {
  return <ProjectWorkbench t={t} onAskAssistant={onAskAssistant} />
}
