/** 展示图谱、筛选工具与模拟状态，不持有加载或选择状态。 */
import { ChartView } from '@deepseek-ai/dsh-yuanshu-doclib/client'
import { useLocaleText } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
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
  const t = useLocaleText()
  return <section className={css.root} aria-label={props.title}>
    <div className={css.toolbar}>
      <div className={css.tools} aria-label={t('ontology.graph.viewLabel')} role="group">
        <button type="button" aria-label={t('ontology.zoomIn')} title={t('ontology.zoomIn')} disabled={props.spec.zoom >= 5}
          onClick={() => { props.onZoom(1) }}>＋</button>
        <button type="button" aria-label={t('ontology.zoomOut')} title={t('ontology.zoomOut')} disabled={props.spec.zoom <= 0.5}
          onClick={() => { props.onZoom(-1) }}>−</button>
        <button type="button" onClick={props.onReset}>{t('ontology.reset')}</button>
      </div>
      <div className={css.tools} aria-label={t('ontology.categoriesLabel')} role="group">
        {props.categories.map(({ key, label, checked }) => <label key={key} className={css[key]}>
          <input type="checkbox" checked={checked} onChange={() => { props.onCategory(key) }} />{label}
        </label>)}
        <label><input type="checkbox" checked={props.spec.showLabels} onChange={props.onLabels} />{t('ontology.showLabels')}</label>
        <label><input type="checkbox" checked={props.autoRotate} onChange={props.onRotate} />{t('ontology.autoRotate')}</label>
      </div>
      <input className={css.search} type="search" aria-label={t('ontology.searchPlaceholder')}
        placeholder={t('ontology.searchPlaceholder')}
        value={props.query} onChange={(event) => { props.onQuery(event.currentTarget.value) }} />
    </div>
    <div className={css.canvas}>
      {props.spec.nodes.length > 0
        ? <ChartView key={props.resetKey} spec={props.spec} onDataClick={props.onSelect} onZoomStep={props.onZoom}
          hint={t('ontology.graph.hint')} hintTitle={t('ontology.graph.hintTitle')} />
        : <p className={css.empty} role="status">{t('ontology.empty')}</p>}
    </div>
    <div className={css.footer}>
      {props.activeLabels && <div className={css.legend}><strong>{props.activeTitle}</strong>
        <span title={props.activeLabels}>{props.activeLabels}</span>
      </div>}
      <span>{t('ontology.nodeStats', { nodes: props.spec.nodes.length, edges: props.spec.edges.length })}</span>
    </div>
    {props.selected && <div className={css.selection}>
      <span>{props.selected}</span>
      {props.onSimulate && <button type="button" onClick={props.onSimulate}>{t('ontology.simulateNode')}</button>}
    </div>}
  </section>
}
