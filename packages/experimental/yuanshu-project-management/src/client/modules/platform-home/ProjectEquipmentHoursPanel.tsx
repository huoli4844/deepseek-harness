/** 项目工作台「设备工时」页签：设备工时数据暂未开放时只做业务说明，不展示推算数值。 */
import css from './project-workbench.module.css'

/**
 * 展示设备工时暂未开放说明与占位；不读取接口、不展示推算数值。
 * @returns 设备工时页签内容。
 */
export function ProjectEquipmentHoursPanel() {
  return <div className={css.stack}>
    <section className={css.notice} aria-label="设备工时">
      <div className={css.noticeHead}>
        <h2>设备工时</h2>
        <span className={css.badge} data-status="not-connected">暂未开放</span>
      </div>
      <p className={css.noticeText}>设备工时数据暂未开放：当前工作台暂无项目设备工时记录，因此不展示设备工时数值，也不按人工工时估算。</p>
      <p className={css.noticeText}>人工工时可在「项目总览」的项目卡片与成本中查看；设备工时：— — —（暂未开放 · 来源：设备工时记录）</p>
    </section>
  </div>
}
