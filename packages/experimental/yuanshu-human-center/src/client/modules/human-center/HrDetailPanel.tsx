/** 人力对象详情通用面板：展示阶段、事实、生命周期时间线、证据、下一步、动作与对象级助手。 */
import type { HrObjectDetail } from './hr-stage-model.ts'
import css from './human-center.module.css'

/** 渲染当前员工或阶段的详情，不负责数据加载或选中状态。 */
export function HrDetailPanel({ detail, question, onQuestionChange, onAsk, onAction, onOpenEmployee }: {
  readonly detail: HrObjectDetail
  readonly question: string
  readonly onQuestionChange: (value: string) => void
  readonly onAsk?: ((prompt: string) => void) | undefined
  readonly onAction?: ((tab: HrObjectDetail['actions'][number]['tab'], resource: string | undefined) => void) | undefined
  readonly onOpenEmployee?: ((employeeKey: string) => void) | undefined
}) {
  const assistantEnabled = onAsk !== undefined
  const ask = (prompt: string): void => { onAsk?.(prompt) }
  const employeeKey = detail.employeeKey
  const showEmployeeAction = employeeKey !== undefined && onOpenEmployee !== undefined
  const showActions = detail.actions.length > 0 && onAction !== undefined
  return <aside className={css.hrDetailPanel} aria-label="人力对象详情">
    <header className={css.hrDetailHeader}>
      <div className={css.hrDetailTitleRow}>
        <h2>{detail.title}</h2>
        <span className={css.hrTag} data-tone={detail.statusTone}>{detail.status}</span>
      </div>
      <p className={css.hrDetailMeta}>{detail.meta}</p>
    </header>
    <div className={css.hrDetailBody}>
      <div className={css.hrFacts}>{detail.facts.map(fact =>
        <div key={fact.label} className={css.hrFact}><span>{fact.label}</span><b>{fact.value}</b></div>)}</div>
      {detail.timeline.length > 0 && <ol className={css.hrTimeline} aria-label="员工生命周期时间线">
        {detail.timeline.map((step, index) => <li key={`${step.label}-${index}`} className={css.hrTimelineItem} data-state={step.state}>
          <span className={css.hrTimelineDot} aria-hidden="true" />
          <div>
            <div className={css.hrTimelineTitle}>
              {step.label}
              {step.date !== undefined && <span className={css.hrTimelineDate}>{step.date}</span>}
            </div>
            <div className={css.hrTimelineDesc}>{step.description}</div>
          </div>
        </li>)}
      </ol>}
      {detail.evidence.length > 0 && <div className={css.hrEvidenceList} aria-label="关联证据">
        {detail.evidence.map(item => <article key={item.key} className={css.hrEvidence}>
          <header><strong>{item.title}</strong>{item.meta !== undefined && <span>{item.meta}</span>}</header>
          <p>{item.description}</p>
        </article>)}
      </div>}
      <div className={css.hrNextBox}><strong>建议下一步</strong><p>{detail.nextStep}</p></div>
      {(showActions || showEmployeeAction) && <div className={css.hrActionRow}>
        {showEmployeeAction && <button type="button" className={css.hrActionButton}
          data-primary={showActions ? undefined : 'true'}
          onClick={() => { onOpenEmployee(employeeKey) }}>查看员工 360</button>}
        {detail.actions.map((action, index) => <button type="button" key={`${action.tab}:${action.resource ?? ''}:${action.label}`}
          className={css.hrActionButton} data-primary={!showEmployeeAction && index === 0 ? 'true' : undefined}
          onClick={() => { onAction?.(action.tab, action.resource) }}>{action.label}</button>)}
      </div>}
      <section className={css.hrAssistant} aria-label="人力助手">
        <header className={css.hrAssistantHead}><strong>人力助手 · 已带入当前对象上下文</strong><span>员工 / 阶段与证据</span></header>
        <div className={css.hrAssistantPrompts}>
          {detail.assistantPrompts.map(prompt => <button type="button" key={prompt} className={css.hrAssistantPrompt}
            disabled={!assistantEnabled} onClick={() => { ask(prompt) }}>{prompt}</button>)}
        </div>
        <form className={css.hrAssistantForm} onSubmit={(event) => {
          event.preventDefault()
          const value = question.trim()
          if (value === '' || !assistantEnabled) return
          ask(value)
          onQuestionChange('')
        }}>
          <input className={css.hrAssistantInput} aria-label="人力助手提问" placeholder="向人力助手提问，或描述要核对的事项…"
            value={question} disabled={!assistantEnabled} onChange={(event) => { onQuestionChange(event.target.value) }} />
          <button type="submit" className={css.hrAssistantSend} disabled={!assistantEnabled || question.trim() === ''}>发送</button>
        </form>
        {!assistantEnabled && <p className={css.hrAssistantDisabled}>当前环境未连接人力助手，可先查看时间线与证据。</p>}
      </section>
    </div>
  </aside>
}
