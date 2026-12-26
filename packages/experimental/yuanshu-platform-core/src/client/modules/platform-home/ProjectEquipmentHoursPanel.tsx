/** 项目工作台「设备工时」页签：字段契约未确认前只说明 B 类占位，不展示推算数值。 */
import css from './project-workbench.module.css'

/** 展示设备工时待接入说明与 B 类占位；不读取接口、不展示推算数值。 */
export function ProjectEquipmentHoursPanel() {
  return <div className={css.stack}>
    <section className={css.notice} aria-label="设备工时">
      <div className={css.noticeHead}>
        <h2>设备工时</h2>
        <span className={css.badge} data-status="not-connected">B · 字段待确认</span>
      </div>
      <p className={css.noticeText}>设备工时接口路径（projects/{'{code}'}/equipment-hours）已在业务目录中存在，但当前宿主代理尚未开放该路径的安全读取，返回字段与设备归属口径待后台确认（B），因此不展示设备工时数值，也不按人工工时推算。</p>
      <p className={css.noticeText}>设备工时：— — —（字段待定 · 来源：projects/{'{code}'}/equipment-hours（宿主代理未接入））</p>
    </section>
  </div>
}
