/** 我的工作台岗位快捷入口：按检验员与质量工程师动线进入业务台账或质量分析。 */
import { QUALITY_QUICK_LINKS, type QualityQuickTarget } from './quality-navigation.ts'
import css from './quality-center.module.css'

/**
 * 渲染岗位快捷入口网格；回调缺失时禁用入口，避免出现无响应的跳转按钮。
 * @param props - 跳转回调。
 * @returns 岗位快捷入口区块。
 */
export function QualityQuickLinks({ onOpen }: {
  readonly onOpen?: ((target: QualityQuickTarget) => void) | undefined
}) {
  return <section className={css.quickPanel} aria-label="岗位快捷入口">
    <header className={css.quickHeader}>
      <h2>岗位快捷入口</h2>
      <span>待我检验 → 不合格与异常处理 → 检验记录与闭环追溯 → 质量分析</span>
    </header>
    <div className={css.quickGrid}>
      {QUALITY_QUICK_LINKS.map(link => <button type="button" key={link.id} className={css.quickLink}
        disabled={onOpen === undefined} onClick={() => { onOpen?.(link.target) }}>
        <span className={css.quickLabel}><strong>{link.label}</strong><small>{link.hint}</small></span>
        <span className={css.quickArrow} aria-hidden>→</span>
      </button>)}
    </div>
  </section>
}
