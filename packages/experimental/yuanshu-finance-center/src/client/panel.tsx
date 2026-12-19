/** 财务中心页面容器；复用工作台已验证的数据源、视图模型和图表容器。 */
import { FinanceCenter } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { workbenchChinese, type WorkbenchT } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
const t: WorkbenchT = (key, params) => Object.entries(params ?? {}).reduce<string>((value, [name, item]) => value.replaceAll('{' + name + '}', String(item)), String(workbenchChinese[key]))
export function Panel({ onAskAssistant }: { readonly onAskAssistant?: ((prompt: string) => void) | undefined }) {
  return <FinanceCenter t={t} onAskAssistant={onAskAssistant} />
}
