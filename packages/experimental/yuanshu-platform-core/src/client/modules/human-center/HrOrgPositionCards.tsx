/** 标准岗位卡片视图：按岗位展示名称、编码、序号与职责说明，并提供编辑入口，替代宽表格。 */
import { useMemo } from 'react'
import type { HrOrgPosition } from './hr-org-model.ts'
import derivedCss from './hr-derived-views.module.css'
import orgCss from './hr-org.module.css'
import positionCss from './hr-position.module.css'

/**
 * 渲染标准岗位卡片网格；按岗位名称排序，说明过长时截断并保留标题提示。
 * @param props - 标准岗位列表与编辑回调。
 * @returns 标准岗位卡片网格。
 */
export function HrOrgPositionCards({ positions, onEdit }: {
  readonly positions: readonly HrOrgPosition[]
  readonly onEdit: (position: HrOrgPosition) => void
}) {
  const sorted = useMemo(() => [...positions].sort((left, right) =>
    left.name.localeCompare(right.name, 'zh-CN')), [positions])
  return <ul className={orgCss.positionCards} aria-label="标准岗位列表">
    {sorted.map((position) => {
      const description = position.description.trim()
      const name = position.name.trim() === '' ? '未命名岗位' : position.name
      return <li key={position.id} className={orgCss.positionCard}>
        <div className={orgCss.positionCardHead}>
          <strong>{name}</strong>
          {position.code.trim() !== '' && <span className={orgCss.positionCode}>{position.code}</span>}
        </div>
        <div className={orgCss.positionMeta}>
          <span>序号 {position.sequence.trim() === '' ? '—' : position.sequence}</span>
          {description === '' && <span className={orgCss.positionMissing}>未填写职责说明</span>}
        </div>
        <p className={orgCss.positionDescription} title={description === '' ? undefined : description}>
          {description === '' ? '暂无职责说明。' : description}
        </p>
        <div className={positionCss.cardActions}>
          <button type="button" className={derivedCss.actionButton} aria-label={`编辑岗位：${name}`}
            onClick={() => { onEdit(position) }}>编辑</button>
        </div>
      </li>
    })}
  </ul>
}
