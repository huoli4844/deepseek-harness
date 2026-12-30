/** 财务对象详情通用面板：展示金额、单据链、字段、证据、下一步、动作与对象级助手。 */
import type { ReactNode } from 'react'
import type { FinanceQueueEvidence, FinanceQueueField, FinanceQueueStep, FinanceQueueTone } from './finance-queue-model.ts'
import css from './finance-center.module.css'

/** 详情面板上的操作按钮描述。 */
export interface FinanceDetailAction {
  readonly label: string
  readonly onClick: () => void
  readonly primary?: boolean
  readonly disabled?: boolean | undefined
  readonly title?: string | undefined
}

/** 渲染当前选中财务对象的详情，不负责数据加载或选中状态。 */
export function FinanceDetailPanel({ title, status, statusTone, meta, amount, amountLabel, summary, steps, fields,
  evidence, nextStep, note, actionHint, actions, extra, assistantPrompts, question, onQuestionChange, onAsk }: {
  readonly title: string
  readonly status: string
  readonly statusTone: FinanceQueueTone
  readonly meta: string
  readonly amount?: string | undefined
  readonly amountLabel?: string | undefined
  readonly summary?: string | undefined
  readonly steps?: readonly FinanceQueueStep[] | undefined
  readonly fields: readonly FinanceQueueField[]
  readonly evidence: readonly FinanceQueueEvidence[]
  readonly nextStep?: string | undefined
  readonly note?: string | undefined
  readonly actionHint?: string | undefined
  readonly actions?: readonly FinanceDetailAction[] | undefined
  /** 详情面板内的对象级扩展区域，例如发票预算分项或行级操作。 */
  readonly extra?: ReactNode | undefined
  readonly assistantPrompts: readonly string[]
  readonly question: string
  readonly onQuestionChange: (value: string) => void
  readonly onAsk?: ((prompt: string) => void) | undefined
}) {
  const ask = (prompt: string): void => { onAsk?.(prompt) }
  const assistantEnabled = onAsk !== undefined
  return <aside className={css.detailPanel} aria-label="财务对象详情">
    <header className={css.detailHeader}>
      <div className={css.detailTitleRow}>
        <h2>{title}</h2>
        <div className={css.detailHeaderSide}>
          <span className={css.queueTag} data-tone={statusTone}>{status}</span>
          {actions !== undefined && actions.length > 0 && <div className={css.detailActions}>
            {actions.map((action, index) => <button key={action.label} type="button" className={css.detailAction}
              data-primary={index === 0 || action.primary === true ? 'true' : undefined}
              disabled={action.disabled} title={action.title} onClick={action.onClick}>{action.label}</button>)}
          </div>}
        </div>
      </div>
      <p className={css.detailMeta}>{meta}</p>
    </header>
    <div className={css.detailBody}>
      {amount !== undefined && <div className={css.detailAmount}>
        <span>{amountLabel ?? '金额'}</span><strong>{amount}</strong>
      </div>}
      {summary !== undefined && <p className={css.detailSummary}>{summary}</p>}
      {nextStep !== undefined && <div className={css.detailNext}><strong>建议下一步</strong><p>{nextStep}</p></div>}
      {actionHint !== undefined && <p className={css.actionHint}>{actionHint}</p>}
      {extra}
      {steps !== undefined && steps.length > 0 && <ol className={css.detailSteps} aria-label="单据链">
        {steps.map(step => <li key={step.label} className={css.detailStep} data-state={step.state}>{step.label}</li>)}
      </ol>}
      {fields.length > 0 && <dl className={css.detailFields}>{fields.map(field =>
        <div key={field.label}><dt>{field.label}</dt><dd>{field.value}</dd></div>)}</dl>}
      {evidence.length > 0 && <div className={css.detailEvidence} aria-label="关联证据">
        {evidence.map(item => <article key={item.key} className={css.evidenceItem}>
          <header><strong>{item.title}</strong>{item.meta !== undefined && <span>{item.meta}</span>}</header>
          <p>{item.description}</p>
        </article>)}
      </div>}
      {(note !== undefined || assistantPrompts.length > 0) && <section className={css.detailMore} aria-label="更多信息与帮助">
        <p className={css.detailMoreTitle}>更多信息与帮助</p>
        <div className={css.detailMoreBody}>
          {note !== undefined && <p className={css.detailSummary}>{note}</p>}
          <section className={css.detailAssistant} aria-label="财务助手">
            <header className={css.detailAssistantHead}><strong>财务助手 · 已带入当前对象上下文</strong><span>当前对象与关联证据</span></header>
            <div className={css.assistantPrompts}>
              {assistantPrompts.map(prompt => <button type="button" key={prompt} className={css.assistantPrompt}
                disabled={!assistantEnabled} onClick={() => { ask(prompt) }}>{prompt}</button>)}
            </div>
            <form className={css.assistantForm} onSubmit={(event) => {
              event.preventDefault()
              const value = question.trim()
              if (value === '' || !assistantEnabled) return
              ask(value)
              onQuestionChange('')
            }}>
              <input className={css.assistantInput} aria-label="财务助手提问" placeholder="向财务助手提问，或描述要核对的材料…"
                value={question} disabled={!assistantEnabled} onChange={(event) => { onQuestionChange(event.target.value) }} />
              <button type="submit" className={css.assistantSend} disabled={!assistantEnabled || question.trim() === ''}>发送</button>
            </form>
            {!assistantEnabled && <p className={css.assistantDisabled}>当前环境未连接财务助手，可先查看证据或明细。</p>}
          </section>
        </div>
      </section>}
    </div>
  </aside>
}
