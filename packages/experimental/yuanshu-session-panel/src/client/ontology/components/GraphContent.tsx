/** 展示图谱、筛选工具与模拟状态，不持有加载或选择状态。 */
import { ChartView } from '@deepseek-ai/dsh-yuanshu-doclib/client'
import type { Category } from '../model.ts'
import type { graphSpec } from '../viewmodel.ts'
import css from './graph-content.module.css'

interface Props {
  readonly title: string
  readonly spec: ReturnType<typeof graphSpec>
  readonly categories: readonly { readonly key: Category; readonly label: string; readonly checked: boolean }[]
  readonly query: string
  readonly activeLabels: string
  readonly activeTitle: string
  readonly selected: string | undefined
  readonly resetKey: number
  readonly onQuery: (value: string) => void
  readonly onCategory: (value: Category) => void
  readonly onLabels: () => void
  readonly autoRotate: boolean
  readonly onRotate: () => void
  readonly onZoom: (direction: -1 | 1) => void
  readonly onReset: () => void
  readonly onSelect: (index: number) => void
  readonly onSimulate: (() => void) | undefined
}

/** 在同一个弹窗内展示企业本体和激活摘要。 */
export function GraphContent(props: Props) {
  return <section className={css.root} aria-label={props.title}>
    <div className={css.toolbar}>
      <div className={css.tools} aria-label="图谱视图" role="group">
        <button type="button" aria-label="放大" title="放大" disabled={props.spec.zoom >= 5}
          onClick={() => { props.onZoom(1) }}>＋</button>
        <button type="button" aria-label="缩小" title="缩小" disabled={props.spec.zoom <= 0.5}
          onClick={() => { props.onZoom(-1) }}>−</button>
        <button type="button" onClick={props.onReset}>复位</button>
      </div>
      <div className={css.tools} aria-label="节点类别" role="group">
        {props.categories.map(({ key, label, checked }) => <label key={key} className={css[key]}>
          <input type="checkbox" checked={checked} onChange={() => { props.onCategory(key) }} />{label}
        </label>)}
        <label><input type="checkbox" checked={props.spec.showLabels} onChange={props.onLabels} />标签</label>
        <label><input type="checkbox" checked={props.autoRotate} onChange={props.onRotate} />自动旋转</label>
      </div>
      <input className={css.search} type="search" aria-label="搜索节点名称" placeholder="搜索节点名称"
        value={props.query} onChange={(event) => { props.onQuery(event.currentTarget.value) }} />
    </div>
    <div className={css.canvas}>
      {props.spec.nodes.length > 0
        ? <ChartView key={props.resetKey} spec={props.spec} onDataClick={props.onSelect} onZoomStep={props.onZoom} />
        : <p className={css.empty} role="status">没有符合条件的节点</p>}
    </div>
    <div className={css.footer}>
      {props.activeLabels && <div className={css.legend}><strong>{props.activeTitle}</strong>
        <span title={props.activeLabels}>{props.activeLabels}</span>
      </div>}
      <span>{props.spec.nodes.length} 个节点 · {props.spec.edges.length} 条关系</span>
    </div>
    {props.selected && <div className={css.selection}>
      <span>{props.selected}</span>
      {props.onSimulate && <button type="button" onClick={props.onSimulate}>模拟激活此节点</button>}
    </div>}
  </section>
}
