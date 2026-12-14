/** 制造订单追溯详情展示：只消费已验证的接口数据，不发起请求。 */
import type { ManufacturingOrderDetail as OrderDetail } from './manufacturing-model.ts'
import { businessTime } from './cost-viewmodel.ts'
import { manufacturingStatus } from './manufacturing-viewmodel.ts'
import css from './cost-dashboard.module.css'

/** 展示订单关联工单及工序，保留业务编号供查证。 */
export function ManufacturingOrderDetail({ detail }: { readonly detail: OrderDetail }) {
  return <section className={css.card} aria-label="订单追溯详情">
    <div className={css.tableHeading}><h2>订单 {detail.order.code} · 工单与工序</h2>
      <span>{detail.order.work_order_count} 张工单 · {detail.order.operation_count} 道工序</span></div>
    <p className={css.detailIntro}>{detail.order.product} · {detail.order.quantity} 件 · {manufacturingStatus(detail.order.status)}
      {detail.order.due_date ? ` · 交期 ${detail.order.due_date}` : ''}</p>
    {detail.work_orders.length === 0 && <p className={css.empty}>此订单尚无关联工单。来源：航宇制造演示数据集。</p>}
    <div className={css.workOrderList}>{detail.work_orders.map(work => <article key={work.code} className={css.workOrder}>
      <div className={css.workOrderHeading}><strong title={work.code}>{work.code}</strong>
        <span>{manufacturingStatus(work.status)} · {work.quantity} 件 · {work.workshop} · 优先级 {work.priority}</span></div>
      <p>计划 {work.plan_start ? businessTime(work.plan_start) : '未排定'} — {work.plan_end ? businessTime(work.plan_end) : '未排定'}</p>
      <div className={css.operationList}>{work.operations.map(operation => <div key={operation.code} className={css.operation}>
        <span title={operation.code}>{operation.code} · {operation.sequence}. {operation.process}</span>
        <span title={operation.work_center}>{operation.work_center}</span>
        <span title={operation.equipment_code ?? '未分配设备'}>{operation.equipment_code ?? '未分配设备'}</span>
        <span>{manufacturingStatus(operation.status)} · {operation.quantity} 件</span>
      </div>)}</div>
      {work.operations.length === 0 && <p className={css.empty}>当前工单没有工序记录。</p>}
    </article>)}</div>
  </section>
}
