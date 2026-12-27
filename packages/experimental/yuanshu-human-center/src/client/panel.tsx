/** 人力中心页面容器；复用工作台已验证的数据源、视图模型和图表容器。 */
import { HumanCenter } from './modules/human-center/HumanCenter.tsx'

/** 渲染人力中心生命周期工作台。 */
export function Panel({ onAskAssistant }: { readonly onAskAssistant?: ((prompt: string) => void) | undefined }) {
  return <HumanCenter onAskAssistant={onAskAssistant} />
}
