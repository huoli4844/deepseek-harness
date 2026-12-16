/** 航宇主对话顶部的工业大脑信息与本体入口。 */
import { useCallback, useState, type ReactNode } from 'react'
import { ontologyFlowCount } from '@deepseek-ai/dsh-yuanshu-doclib/client'
import type { SnapshotSelectorHook } from '@deepseek-ai/dsh-client-ui-slots/client'
import { OntologyDialog } from './ontology/index.ts'
import type { TurnMessageSnapshot } from './ontology-flow/turn-message-store.ts'
import css from './conversation-banner.module.css'

const EMPTY_TURN_SNAPSHOT: TurnMessageSnapshot = { sessionId: undefined, messages: [] }
const EMPTY_TURN_HOOK: SnapshotSelectorHook<TurnMessageSnapshot> = selector => selector(EMPTY_TURN_SNAPSHOT)

/**
 * 在消息滚动区域之外展示固定的业务背景。
 * @param props - 宿主提供的消息与输入区域，以及当前轮次文本 Hook。
 * @returns 信息栏和原有会话内容。
 */
export function ConversationBanner({ children, useTurnMessages }: {
  readonly children: ReactNode
  readonly useTurnMessages?: SnapshotSelectorHook<TurnMessageSnapshot> | undefined
}) {
  const [open, setOpen] = useState(false)
  const close = useCallback(() => { setOpen(false) }, [])
  const hook = useTurnMessages ?? EMPTY_TURN_HOOK
  const messages = hook(snapshot => snapshot.messages)
  return <>
    <section className={css.banner} aria-label="工业大脑信息">
      <div className={css.identity}>
        <strong>元枢工业 AI 大脑</strong>
        <span>汽车事业部 · 制造企业运营系统本体 v1.1.17 + 制造领域垂直模型</span>
      </div>
      <button className={css.ontology} type="button" aria-haspopup="dialog" aria-expanded={open}
        onClick={() => { setOpen(true) }}>本体 {ontologyFlowCount} 流程</button>
    </section>
    {children}
    {open && <OntologyDialog mode="browse" onClose={close} messages={messages} />}
  </>
}
