/** 项目管理工作台通用展示原语：占位值与数据状态标签，不判断业务档位。 */
import type { DataStatus } from './project-workbench-model.ts'
import css from './project-workbench.module.css'

/**
 * 将视图模型给出的数据状态映射为业务化标签，不暴露研发术语。
 * @param status - 视图模型判定的数据状态。
 * @returns 对应的中文业务状态标签。
 */
export function dataStatusText(status: DataStatus): string {
  return status === 'ready' ? '数据已接入 · 暂无记录' : status === 'pending' ? '明细暂未提供' : '暂未开放'
}

/**
 * 渲染缺失值占位，同时标注状态与数据来源。
 * @param props - 数据状态与数据来源名称。
 * @returns 占位符与状态来源说明。
 */
export function MissingValue({ status, source }: { readonly status: DataStatus; readonly source: string }) {
  return <span className={css.missingInline}>
    <strong>— — —</strong>
    <small>{dataStatusText(status)} · {source}</small>
  </span>
}

/**
 * 渲染数据状态徽标。
 * @param props - 数据状态。
 * @returns 带状态样式的徽标。
 */
export function StatusBadge({ status }: { readonly status: DataStatus }) {
  return <span className={css.badge} data-status={status}>{dataStatusText(status)}</span>
}
