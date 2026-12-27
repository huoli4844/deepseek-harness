/** 人力专题视图外框：标题、说明与加载/受限/失败状态统一呈现。 */
import type { ReactNode } from 'react'
import type { HrDerivedState } from './useHrDerivedRows.ts'
import css from './hr-derived-views.module.css'

/**
 * 渲染专题视图标题与状态；仅在数据就绪时渲染内容。
 * @param props - 标题、说明、加载状态、重试回调、可替换的加载/权限文案、加载中内容开关与内容。
 * @returns 专题视图容器。
 */
export function HrDerivedFrame({ title, description, state, reload, loadingText, deniedText, showContentWhileLoading = false, children }: {
  readonly title: string
  readonly description: string
  readonly state: HrDerivedState
  readonly reload: () => void
  readonly loadingText?: string
  readonly deniedText?: string
  /** 为 true 时加载中也渲染子内容，由子视图自行展示骨架占位。 */
  readonly showContentWhileLoading?: boolean
  readonly children: ReactNode
}) {
  return <section className={css.view} aria-label={title}>
    <header className={css.header}>
      <div>
        <h2>{title}</h2>
        <p>{description}</p>
      </div>
      <button type="button" className={css.actionButton} disabled={state === 'loading'} onClick={reload}>刷新</button>
    </header>
    {state === 'loading' && !showContentWhileLoading && <p className={css.message} role="status">{loadingText ?? '正在读取单据…'}</p>}
    {state === 'denied' && <p className={css.alert} role="alert">
      {deniedText ?? '当前账号没有读取该专题所需人力单据的权限。'}</p>}
    {state === 'failure' && <p className={css.alert} role="alert">专题数据读取失败。
      <button type="button" className={css.actionButton} onClick={reload}>重试</button></p>}
    {(state === 'ready' || (state === 'loading' && showContentWhileLoading)) && children}
  </section>
}
