/** 质量中心页面容器；复用工作台已验证的数据源、视图模型和图表容器。 */
import { QualityCenter } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { workbenchChinese, type WorkbenchT } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
const t: WorkbenchT = (key, params) => Object.entries(params ?? {}).reduce<string>((value, [name, item]) => value.replaceAll('{' + name + '}', String(item)), String(workbenchChinese[key]))

/** 渲染质量中心工作台与只读业务台账。 */
export function Panel({ onAskAssistant }: { readonly onAskAssistant?: ((prompt: string) => void) | undefined }) {
  return <QualityCenter t={t} onAskAssistant={onAskAssistant} />
}
