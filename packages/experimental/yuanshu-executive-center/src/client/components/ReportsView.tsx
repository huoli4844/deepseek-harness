/**
 * 经营报告展示组件：模板设计草稿、草稿缺口、口径说明与助手入口。
 *
 * 纯展示组件；不伪造保存接口或草稿数据，助手调用通过注入回调交给容器。
 */
import type { ReportsViewModel } from '../view-model.ts'
import { FieldCard, SectionCard } from './Primitives.tsx'
import css from '../executive.module.css'

/** 经营报告组件属性。 */
export interface ReportsViewProps {
  readonly model: ReportsViewModel
  readonly onAskAssistant: (prompt: string, label: string) => void
}

/**
 * 渲染经营报告页签。
 * @param props - 报告展示模型与助手回调。
 * @returns 经营报告元素。
 */
export function ReportsView({ model, onAskAssistant }: ReportsViewProps) {
  return (
    <div className={css.stack}>
      <SectionCard title="报告模板" note="以下为模板设计草稿，不代表已保存报告。">
        <div className={css.templateGrid}>
          {model.templates.map(template => (
            <article key={template.id} className={css.templateCard}>
              <header className={css.templateHeader}>
                <h3 className={css.templateTitle}>{template.title}</h3>
                <span className={css.statusTag}>{template.status}</span>
              </header>
              <p className={css.templateStructure}>{template.structure}</p>
              <small className={css.source}>{template.note}</small>
            </article>
          ))}
        </div>
      </SectionCard>
      <SectionCard title="报告草稿" note={model.draftsNote}>
        <FieldCard label="已保存报告" field={model.draftsPlaceholder} />
        <p className={css.hint}>{model.draftsNote}</p>
      </SectionCard>
      <SectionCard title="数据口径说明" note="按 A/B/C 档位标明数据成熟度，未接入项不在报告中编造数值。">
        <div className={css.caliberGrid}>
          {model.caliber.map(group => (
            <article key={group.grade} className={css.caliberCard} data-grade={group.grade}>
              <header className={css.templateHeader}>
                <h3 className={css.templateTitle}>{group.title}</h3>
                <span className={css.statusTag} data-grade={group.grade}>{group.grade}</span>
              </header>
              <ul className={css.caliberList}>
                {group.items.map(item => <li key={item}>{item}</li>)}
              </ul>
            </article>
          ))}
        </div>
      </SectionCard>
      <SectionCard title="助手生成草稿" note={model.assistantNote}>
        <div className={css.promptButtons}>
          {model.prompts.map(prompt => (
            <button
              key={prompt.id}
              type="button"
              className={css.actionButton}
              onClick={() => { onAskAssistant(prompt.prompt, prompt.label) }}
            >
              请助手生成{prompt.label}
            </button>
          ))}
        </div>
      </SectionCard>
    </div>
  )
}
