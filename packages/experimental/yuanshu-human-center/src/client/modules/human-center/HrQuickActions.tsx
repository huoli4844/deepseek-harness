/** 人力工作台快捷办理：按 HRBP 高频动作打开预填上下文的单据表单，保存后交给调用方刷新数据。 */
import { useCallback, useMemo, useState } from 'react'
import { HrRecordForm } from './HrRecordForm.tsx'
import type { HrResourceSchema } from './hr-resource-model.ts'
import css from './human-center.module.css'

/** 一条快捷办理动作及其初始表单上下文。 */
export interface HrQuickAction {
  readonly id: string
  readonly label: string
  readonly resource: string
  readonly description?: string | undefined
  readonly includeFields?: readonly string[] | undefined
  readonly initialValues?: Readonly<Record<string, string>> | undefined
  readonly initialLabels?: Readonly<Record<string, string>> | undefined
}

/**
 * 渲染一组快捷办理入口，只显示当前 schema 已就绪的单据类型。
 * @param props - 区块标题、说明、schema 映射、动作清单与保存后回调。
 * @returns 快捷办理区块及当前打开的新增表单。
 */
export function HrQuickActions({ title, description, schemaMap, actions, onSaved }: {
  readonly title: string
  readonly description?: string | undefined
  readonly schemaMap: Readonly<Record<string, HrResourceSchema>>
  readonly actions: readonly HrQuickAction[]
  readonly onSaved?: ((resource: string, result: unknown) => void) | undefined
}) {
  const [active, setActive] = useState<{ readonly key: string; readonly action: HrQuickAction }>()
  const [notice, setNotice] = useState('')
  const available = useMemo(() => actions.filter(action => schemaMap[action.resource] !== undefined), [actions, schemaMap])
  const close = useCallback(() => { setActive(undefined) }, [])
  const saved = useCallback((result: unknown) => {
    if (active === undefined) return
    const label = active.action.label
    setActive(undefined)
    setNotice(`已新增「${label}」记录，可在对应台账继续办理后续状态。`)
    onSaved?.(active.action.resource, result)
  }, [active, onSaved])
  if (available.length === 0) return null
  return <section className={css.hrQuickActions} aria-label={title}>
    <div className={css.hrQuickMain}>
      <strong>{title}</strong>
      {description !== undefined && <span>{description}</span>}
    </div>
    <div className={css.hrQuickButtons}>
      {available.map(action => <button type="button" key={action.id} className={css.hrAuxButton}
        title={action.description} onClick={() => {
          setNotice('')
          setActive({ key: `${action.id}-${String(Date.now())}`, action })
        }}>{action.label}</button>)}
    </div>
    {notice !== '' && <p className={css.hrNotice} role="status">{notice}</p>}
    {active !== undefined && <HrRecordForm key={active.key} resource={active.action.resource}
      schema={schemaMap[active.action.resource]} mode="create"
      includeFields={active.action.includeFields}
      initialValues={active.action.initialValues}
      initialLabels={active.action.initialLabels}
      onClose={close} onSaved={saved} />}
  </section>
}
