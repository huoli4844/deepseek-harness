/** 生效公告展示卡片：只展示后台已声明字段，区分加载、受限、失败与空列表。 */
import type { AffairsLoadState, NoticeRow } from '../affairs-model.ts'
import css from '../../public-center.module.css'

/**
 * 渲染生效公告区块。
 * @param props - 公告读取状态与展示行。
 * @returns 公告区块元素。
 */
export function NoticesCard({ state }: { readonly state: AffairsLoadState<readonly NoticeRow[]> }) {
  return (
    <section className={css.section} aria-label="公告">
      <header className={css.sectionHeader}>
        <h3 className={css.sectionTitle}>公告</h3>
        <p className={css.sectionNote}>读取当前生效公告，仅展示标题、内容、生效时间与发布人。</p>
      </header>
      {state.kind === 'loading' && <p className={css.myWorkEmpty} role="status">正在读取公告…</p>}
      {state.kind === 'denied' && <p className={css.stateNotice}>当前账号无权读取公告或登录状态已失效。</p>}
      {state.kind === 'failure' && <p className={css.stateNotice}>公告读取失败，请稍后重试。</p>}
      {state.kind === 'ready' && state.value.length === 0 && <p className={css.myWorkEmpty}>当前没有生效中的公告。</p>}
      {state.kind === 'ready' && state.value.length > 0 && (
        <ul className={css.affairsRowList}>
          {state.value.map(notice => (
            <li key={notice.id} className={css.rowItem}>
              <span className={css.rowTitle}>{notice.title}</span>
              <span className={css.rowDetail}>{notice.content}</span>
              <span className={css.fieldMeta}>生效时间：{notice.effectiveRange} · 发布人：{notice.creator || '—'}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
