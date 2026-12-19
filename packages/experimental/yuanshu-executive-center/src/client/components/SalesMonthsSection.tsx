/**
 * 月度销售合同签约额区块：经营驾驶舱与经营总览共用。
 *
 * 纯展示组件，只渲染视图模型给出的月份金额行，不自行计算或补零。
 */
import type { SalesMonthsModel } from '../view-model.ts'
import { FieldCard, SectionCard, SectionNotice } from './Primitives.tsx'
import css from '../executive.module.css'

/** 月度销售区块属性。 */
export interface SalesMonthsSectionProps {
  readonly model: SalesMonthsModel
}

/**
 * 渲染月度销售合同签约额。
 * @param props - 销售月度展示模型。
 * @returns 区块元素。
 */
export function SalesMonthsSection({ model }: SalesMonthsSectionProps) {
  return (
    <SectionCard title="月度销售合同签约额" note={model.note}>
      {model.state !== 'ready'
        ? <SectionNotice state={model.state} what="月度销售签约额" />
        : model.rows.length === 0
          ? <FieldCard label="近六个月销售签约额" field={model.placeholder} />
          : (
            <ul className={css.monthList} aria-label="月度销售合同签约额">
              {model.rows.map(row => (
                <li key={row.month} className={css.monthRow}>
                  <span>{row.month}</span>
                  <strong>{row.amount}</strong>
                </li>
              ))}
            </ul>
          )}
    </SectionCard>
  )
}
