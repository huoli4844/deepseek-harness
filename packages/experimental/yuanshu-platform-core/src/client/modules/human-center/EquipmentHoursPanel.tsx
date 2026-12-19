/** 项目投入“设备工时”展示：宿主代理未开放安全读取前只说明 B 类字段待确认，不伪造数据。 */
import css from './human-center.module.css'

/** 展示设备工时待接入说明与占位；不读取接口、不展示推算数值。 */
export function EquipmentHoursPanel() {
  return <section className={css.panel} aria-label="设备工时">
    <header>
      <h2>设备工时</h2>
      <span className={css.hrTag} data-tone="warn">B · 字段待确认</span>
    </header>
    <p className={css.explanation}>
      设备工时接口路径（projects/{'{code}'}/equipment-hours）已在业务目录中存在，但当前宿主代理尚未开放该路径的安全读取，返回字段与设备归属口径待后台确认（B），因此不展示设备工时数值，也不按人工工时推算。
    </p>
    <div className={css.hrIntroGrid}>
      <div className={css.hrIntroStat} data-tone="warn">
        <span>设备工时</span>
        <strong>— — —</strong>
        <small>字段待定 · 来源：projects/{'{code}'}/equipment-hours（宿主代理未接入）</small>
      </div>
    </div>
  </section>
}
