/** 人力中心工作台容器：按生命周期阶段组织员工/候选人，维护焦点筛选与选中对象详情。 */
import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { HrDetailPanel } from './HrDetailPanel.tsx'
import type { HrObjectDetail, HrStageKey } from './hr-stage-model.ts'
import { hrAssistantPrompt, hrStageBoard } from './hr-stage-viewmodel.ts'
import type { HumanRecordCount } from './records-source.ts'
import type { HumanBoard } from './model.ts'
import type { HrTabId } from './hr-resource-model.ts'
import css from './human-center.module.css'

/** 展示生命周期阶段视图、员工时间线与对象级人力助手。 */
export function HrStageWorkbench({ board, counts, loading, error, onOpen, onOpenFlow, onAskAssistant, queue }: {
  readonly board: HumanBoard
  readonly counts?: readonly HumanRecordCount[] | undefined
  readonly loading: boolean
  readonly error: boolean
  readonly onOpen?: ((tab: HrTabId, resource: string | undefined) => void) | undefined
  readonly onOpenFlow?: (() => void) | undefined
  readonly onAskAssistant?: ((prompt: string) => void) | undefined
  /** 位于阶段 KPI 带与阶段主列表之间的待办队列区块。 */
  readonly queue?: ReactNode
}) {
  const view = useMemo(() => hrStageBoard(board, counts), [board, counts])
  const [activeStage, setActiveStage] = useState<HrStageKey | 'all'>('all')
  const [selectedId, setSelectedId] = useState('')
  const [question, setQuestion] = useState('')
  const stages = activeStage === 'all' ? view.stages : view.stages.filter(stage => stage.key === activeStage)
  const choices = stages.flatMap(stage => stage.people.length > 0
    ? stage.people.map(person => ({ id: person.id, detail: person.detail }))
    : [{ id: `stage:${stage.key}`, detail: stage.detail }])
  const selectedChoice = choices.find(item => item.id === selectedId)
    ?? choices.find(item => item.id.startsWith('event:')) ?? choices[0]
  const selectedDetail: HrObjectDetail | undefined = selectedChoice?.detail ?? view.stages[0]?.detail
  const askSelected = useCallback((prompt: string) => {
    if (selectedDetail !== undefined) onAskAssistant?.(hrAssistantPrompt(selectedDetail, prompt))
  }, [onAskAssistant, selectedDetail])
  const changeStage = (next: HrStageKey | 'all'): void => {
    setActiveStage(next)
    setSelectedId('')
    setQuestion('')
  }
  return <div className={css.hrWorkbench}>
    {error && <p className={css.alert} role="alert">员工生命周期概览读取失败，请刷新重试。</p>}
    <div className={css.hrFocusRow}>
      {view.focuses.map(focus => <button type="button" key={focus.key} className={css.hrFocusCard}
        data-tone={focus.tone} aria-pressed={activeStage === focus.stage}
        onClick={() => { changeStage(activeStage === focus.stage ? 'all' : focus.stage) }}>
        <span>{focus.label}</span><strong>{focus.value}</strong><small>{focus.note}</small>
      </button>)}
    </div>
    {queue}
    <div className={css.hrWorkbenchLayout}>
      <section className={css.hrStagePanel} aria-label="员工生命周期阶段">
        <header className={css.hrQueueHeader}>
          <div><h2>员工与阶段</h2><span>{loading ? '正在读取生命周期…' : '当前阶段与最近变更'}</span></div>
          <div className={css.hrFilters} role="group" aria-label="阶段筛选">
            <button type="button" className={css.hrFilter} aria-pressed={activeStage === 'all'}
              onClick={() => { changeStage('all') }}>全部阶段</button>
            {view.stages.map(stage => <button type="button" key={stage.key} className={css.hrFilter}
              aria-pressed={activeStage === stage.key} onClick={() => { changeStage(stage.key) }}>
              {stage.label}{stage.count === undefined ? '' : ` ${stage.count}`}
            </button>)}
          </div>
        </header>
        <div className={css.hrStageList}>
          {stages.map(stage => <section key={stage.key} className={css.hrStageBlock} aria-label={`${stage.label}阶段`}>
            <h3 className={css.hrStageTitle} data-tone={stage.key === 'exit' ? 'warn' : 'accent'}>
              <span>{stage.label}{stage.count !== undefined && <small> · {stage.count} 人</small>}</span>
              <small>{stage.highlight}</small>
            </h3>
            {stage.people.length > 0 ? stage.people.map((person) => {
              const selectedPerson = selectedChoice?.id === person.id
              return <button type="button" key={person.id} className={css.hrPersonRow}
                aria-current={selectedPerson ? 'true' : undefined} onClick={() => { setSelectedId(person.id); setQuestion('') }}>
                <span className={css.hrPersonMain}>
                  <span className={css.hrPersonName}>{person.title}
                    {person.tags.map(tag => <span key={tag.label} className={css.hrTag} data-tone={tag.tone}>{tag.label}</span>)}
                  </span>
                  <span className={css.hrPersonSubtitle}>{person.subtitle}</span>
                  <span className={css.hrPersonMeta}>{person.meta}</span>
                </span>
                <span className={css.hrPersonSide}><small>{stage.label}</small></span>
              </button>
            }) : <button type="button" className={css.hrPersonRow}
              aria-current={selectedChoice?.id === `stage:${stage.key}` ? 'true' : undefined}
              onClick={() => { setSelectedId(`stage:${stage.key}`); setQuestion('') }}>
              <span className={css.hrPersonMain}>
                <span className={css.hrPersonName}>{stage.label}阶段 <span className={css.hrTag} data-tone="accent">{stage.count ?? '—'} 人</span></span>
                <span className={css.hrPersonSubtitle}>近期变更事件中暂无该阶段员工 · 共 {stage.count ?? '—'} 人</span>
                <span className={css.hrPersonMeta}>{stage.highlight}</span>
              </span>
              <span className={css.hrPersonSide}><small>{stage.description}</small></span>
            </button>}
          </section>)}
        </div>
      </section>
      {selectedDetail !== undefined ? <HrDetailPanel detail={selectedDetail} question={question}
        onQuestionChange={setQuestion} onAsk={onAskAssistant === undefined ? undefined : askSelected}
        onAction={onOpen} />
        : <aside className={css.hrDetailPanel}><p className={css.hrEmpty}>选择左侧员工或阶段查看生命周期时间线与证据。</p></aside>}
    </div>
    <div className={css.hrAuxStrip}>
      <span>阶段总览与时间线</span>
      <span className={css.hrAuxActions}>
        {onOpen !== undefined && <button type="button" className={css.hrAuxButton}
          onClick={() => { onOpen('employee', 'contracts') }}>查看合同台账</button>}
        {onOpenFlow !== undefined && <button type="button" className={css.hrAuxButton} onClick={onOpenFlow}>业务图谱</button>}
      </span>
    </div>
  </div>
}
