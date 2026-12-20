/** 本体节点提示条：从对话文本中识别流程节点，用户确认后再跳转到本体决策流程并高亮节点。 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { useLocaleId, useLocaleText } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { OntologyFlow } from './model.ts'
import { ONTOLOGY_FLOW_VIEW_ID, type OntologyNodeFocus } from './focus.ts'
import { loadOntologyFlows } from './source.ts'
import { ontologyTextTranslator } from './ontology-i18n.ts'
import { chatMentionMessages } from './mention-source.ts'
import {
  currentTurnMessages, findOntologyMention, latestExchange, type MentionMessage, type OntologyMention,
} from './mentions.ts'
import css from './ontology-mention.module.css'

/** 提示条注入的视图打开回调。 */
export interface OntologyMentionInjected {
  /**
   * 请求对话外壳切换到目标视图并传入节点聚焦。
   * @param view - 目标对话视图标识。
   * @param focus - 要应用的节点聚焦请求。
   * @returns 是否已排队。
   */
  readonly requestViewOpen: (view: string, focus: OntologyNodeFocus) => boolean
  /** 发布当前轮次对话文本，供根级企业本体图谱入口读取。 */
  readonly publishTurnMessages?: ((messages: readonly MentionMessage[]) => void) | undefined
  /** 会话卸载时清理当前轮次文本。 */
  readonly clearTurnMessages?: (() => void) | undefined
}

/** 对话输入栏上方的本体节点跳转确认提示条属性。 */
export type OntologyMentionDockProps = PropsRuntime<'conversation.input.dock'> & OntologyMentionInjected

/**
 * 监听当前会话新增的对话文本，命中本体节点时显示确认条，点击后再跳转高亮。
 * @param props - 对话标准 Hook 与视图打开回调。
 * @returns 提示条，或没有命中时的空渲染。
 */
export function OntologyMentionDock({
  useConversation, useSession, requestViewOpen, publishTurnMessages, clearTurnMessages,
}: OntologyMentionDockProps) {
  const t = useLocaleText()
  const localeId = useLocaleId()
  const chat = useConversation(snapshot => snapshot.views.get('chat'))
  const blank = useSession(session => session.blank)
  const messages = useMemo(() => chatMentionMessages(chat), [chat])
  const turnMessages = useMemo(() => currentTurnMessages(messages), [messages])
  useEffect(() => { publishTurnMessages?.(turnMessages) }, [publishTurnMessages, turnMessages])
  useEffect(() => () => { clearTurnMessages?.() }, [clearTurnMessages])
  const [flows, setFlows] = useState<readonly OntologyFlow[]>([])
  const [prompt, setPrompt] = useState<OntologyMention | null>(null)
  const baseline = useRef<number | null>(null)
  const suppressed = useRef<string | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    void loadOntologyFlows(controller.signal, t, ontologyTextTranslator(localeId)).then((loaded) => {
      if (!controller.signal.aborted) setFlows(loaded)
    }, () => {
      // 目录读取失败时保持静默，不影响正常对话。
      if (!controller.signal.aborted) setFlows([])
    })
    return () => { controller.abort() }
  }, [localeId, t])

  useEffect(() => {
    if (baseline.current !== null) return
    if (blank) {
      baseline.current = 0
      return
    }
    if (chat === undefined) return
    if (chat.order.length === 0 && messages.length === 0) return
    baseline.current = messages.reduce((max, message) => Math.max(max, message.seq), 0)
  }, [blank, chat, messages])

  useEffect(() => {
    if (chat === undefined || baseline.current === null || flows.length === 0) return
    const exchange = latestExchange(messages, baseline.current)
    const mention = findOntologyMention(flows, exchange)
    if (mention === null) {
      setPrompt(null)
      return
    }
    if (suppressed.current === mention.signature) {
      setPrompt(current => current?.signature === mention.signature ? null : current)
      return
    }
    setPrompt(current => current?.signature === mention.signature ? current : mention)
  }, [chat, blank, messages, flows])

  if (prompt === null) return null
  const applyFocus = (): void => {
    suppressed.current = prompt.signature
    requestViewOpen(ONTOLOGY_FLOW_VIEW_ID, prompt.focus)
    setPrompt(null)
  }
  const dismiss = (): void => {
    suppressed.current = prompt.signature
    setPrompt(null)
  }
  return <section className={css.root} aria-label={t('mention.ariaLabel')} role="status">
    <span className={css.text}>
      {t('mention.prefix')}
      <strong className={css.node}>{prompt.focus.nodeName}</strong>
      <span className={css.flow}>{t('mention.flowSuffix', { title: prompt.focus.flowTitle })}</span>
    </span>
    <button type="button" className={css.open} onClick={applyFocus}>{t('mention.openFlow')}</button>
    <button type="button" className={css.dismiss} onClick={dismiss}>{t('mention.dismiss')}</button>
  </section>
}
