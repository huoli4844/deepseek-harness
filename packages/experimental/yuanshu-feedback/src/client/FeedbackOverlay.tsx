/** Harness 反馈浮层容器；感知当前面板，不依赖工作台运行状态。 */
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import { FloatingFeedback } from './FloatingFeedback.tsx'
import { feedbackText } from './feedback-locales.ts'

/** 各页面共享一个入口，反馈打开后保留其触发位置。 */
export function FeedbackOverlay({ usePanelInfo, pageTitle }: Pick<PropsRuntime<'shell.overlay'>, 'usePanelInfo'> & {
  readonly pageTitle: (id: string) => string
}) {
  const panel = usePanelInfo(info => info.activePanelId)
  return <FloatingFeedback t={feedbackText} pageTitle={panel ? pageTitle(panel) : '对话'} pagePath={panel ? `/panels/${panel}` : '/conversation'} />
}
