/** 项目助手交互区：带入当前项目、个人事项或分析上下文向工作台助手提问，不直接调用后台接口。 */
import { useState } from 'react'
import css from './project-workbench.module.css'

/**
 * 渲染项目助手的提示问题与提问输入框。
 * @param props - 标题、预设问题、对象上下文与工作台助手回调。
 * @returns 项目助手区域；未提供助手回调时按钮禁用并说明原因。
 */
export function ProjectAssistant({ title, prompts, context, onAskAssistant }: {
  readonly title: string
  readonly prompts: readonly string[]
  readonly context?: string | undefined
  readonly onAskAssistant?: ((prompt: string) => void) | undefined
}) {
  const [question, setQuestion] = useState('')
  const ask = (prompt: string) => {
    const value = prompt.trim()
    if (value === '' || onAskAssistant === undefined) return
    onAskAssistant(context === undefined || context === '' ? value : `${context}\n${value}`)
  }
  return <details className={css.assistantDetails}>
    <summary>项目助手</summary>
    <section className={css.assistant} aria-label="项目助手">
      <header className={css.assistantHead}><strong>项目助手</strong><span>{title}</span></header>
      <div className={css.assistantPrompts}>
        {prompts.map(prompt => <button type="button" key={prompt} className={css.assistantPrompt}
          disabled={onAskAssistant === undefined} onClick={() => { ask(prompt) }}>{prompt}</button>)}
      </div>
      <form className={css.assistantForm} onSubmit={(event) => {
        event.preventDefault()
        const value = question.trim()
        if (value === '' || onAskAssistant === undefined) return
        ask(value)
        setQuestion('')
      }}>
        <input className={css.assistantInput} aria-label="项目助手提问" placeholder="向项目助手提问，或描述要核对的进展…"
          value={question} disabled={onAskAssistant === undefined} onChange={(event) => { setQuestion(event.target.value) }} />
        <button type="submit" className={css.assistantSend}
          disabled={onAskAssistant === undefined || question.trim() === ''}>发送</button>
      </form>
      {onAskAssistant === undefined && <p className={css.assistantDisabled}>当前环境未连接项目助手，可先查看项目数据。</p>}
    </section>
  </details>
}
