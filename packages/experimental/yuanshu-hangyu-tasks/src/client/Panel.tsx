/** 航宇待办内容区，只渲染清单快照和操作入口，不访问存储。 */
import { useEffect, useRef, useState } from 'react'
import { IconChecklistOutlineRegular as List,
  IconUsersOutlineRegular as People, IconWarningTriangleOutlineRegular as Risk,
  IconListPenOutlineRegular as File, IconRefreshOutlineRegular as Refresh,
  IconPinOutlineRegular as Pin, IconLightOutlineRegular as Tip,
  IconCheckCircleOutlineRegular as Check, IconTrashOutlineRegular as Trash,
  IconEditOutlineRegular as Edit, IconChevronRightOutlineRegular as Grip,
  Tooltip } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { useLocaleText } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { HangyuTodoItem, HangyuTodoPatch, Selection } from './model.ts'
import { kindLabel, kinds, statusLabel, statuses, type TodoViewModel } from './viewmodel.ts'
import css from './panel.module.css'

interface Props {
  readonly value: TodoViewModel
  readonly state: 'loading' | 'ready' | 'failed'
  readonly busy?: boolean
  readonly error?: string | undefined
  readonly onRefresh: () => void
  readonly onToggle: (item: HangyuTodoItem) => Promise<void>
  readonly onRemove: (item: HangyuTodoItem) => Promise<void>
  readonly select: (selection: Selection) => void
  readonly widths: readonly number[]
  readonly resize: (widths: readonly number[]) => void
  readonly editing: string | undefined
  readonly edit: (id?: string) => void
  readonly save: (item: HangyuTodoItem, patch: HangyuTodoPatch) => Promise<void>
}
const icons = { 任务: List, 里程碑: Pin, 会议: People, 风险: Risk, 文档: File }
const metrics = [List, Refresh, Risk, Pin]
/** 仅当内容被截断时显示完整文本的浮层提示。 */
const CLIPPED_TOOLTIP = { side: 'top', portal: true, onlyWhenClipped: true, delayMs: 150 } as const
const columns = [['title', 'column.title'], ['kind', 'column.kind'], ['status', 'column.status'],
  ['dueAt', 'column.dueAt'], ['updatedAt', 'column.updatedAt'], ['priority', 'column.priority']] as const

function Overview({ value, select }: Props) {
  const t = useLocaleText()
  const { selection } = value
  return <>
    <div className={css.filters}>
      <div><strong>{t('filter.status')}</strong>{statuses.map(status => <button key={status} aria-pressed={value.status === status}
        onClick={() =>{  select({ ...selection, status }) }}>{statusLabel(status, t)}</button>)}</div>
      <div><strong title={t('filter.kindHint')}>{t('filter.kind')}</strong>{kinds.map((kind) => {
        const Icon = icons[kind]
        return <button key={kind} aria-pressed={selection.kind === kind}
          onClick={() =>{  select({ ...selection, kind: selection.kind === kind ? '' : kind }) }}><Icon size={16} />{kindLabel(kind, t)}</button>
      })}</div>
    </div>
    <div className={css.cards}>{value.cards.map((card, index) => {
      const Icon = metrics[index] ?? List
      return <article key={card.label} data-tone={card.tone}>
        <span className={css.icon}><Icon size={22} /></span><strong>{card.label}</strong>
        <b>{t('cards.count', { count: card.count })}</b><small>{card.detail}</small>
      </article>
    })}</div>
  </>
}

function Grid({ value, select, widths, resize, onToggle, onRemove, edit, onRefresh }: Props) {
  const t = useLocaleText()
  const { selection } = value
  const titleWidth = widths[0] ?? 0
  const minWidth = (titleWidth > 0 ? titleWidth : 220) + widths.slice(1).reduce((sum, width) => sum + width, 112)
  return <div className={css.scroll}><table style={{ minWidth }}>
    <colgroup>{columns.map(([key], i) => (
      <col key={key} style={i === 0 && titleWidth <= 0 ? undefined : { width: widths[i] }} />
    ))}<col style={{ width: 112 }} /></colgroup>
    <thead><tr>{columns.map(([key, labelKey], i) => {
      const active = selection.sort === key
      return <th key={key} aria-sort={active ? selection.descending ? 'descending' : 'ascending' : 'none'}>
        <button onClick={() =>{  select({ ...selection, sort: key, descending: active && !selection.descending }) }}>
          {t(labelKey)}{active && (selection.descending ? ' ↓' : ' ↑')}</button>
        <span className={css.handle} onPointerDown={(event) => {
          const start = event.clientX
          const target = event.currentTarget
          target.setPointerCapture(event.pointerId)
          const base = titleWidth > 0 ? widths : [220, ...widths.slice(1)]
          target.onpointermove = (move) => {
            resize(base.map((width, n) => n === i ? Math.max(n === 0 ? 160 : 56, width + move.clientX - start) : width))
          }
          target.onlostpointercapture = () => { target.onpointermove = null }
        }} />
      </th>
    })}<th>{t('column.actions')}<button title={t('action.refresh')} aria-label={t('action.refresh')} onClick={onRefresh}><Refresh size={14} /></button></th></tr></thead>
    <tbody>{value.rows.map((row) => {
      const Icon = icons[row.kind]
      const kind = kindLabel(row.kind, t)
      const status = statusLabel(row.status, t)
      const action = row.done ? t('action.restore') : t('action.complete')
      const Toggle = row.done ? Refresh : Check
      return <tr key={row.id} data-tone={row.tone}>
        <Tooltip label={[row.title, row.note].filter(Boolean).join('\n')} {...CLIPPED_TOOLTIP}>
          <td><div className={css.name}>
            <span className={css.icon}><Icon size={16} /></span><strong>{row.title}</strong></div></td>
        </Tooltip>
        <Tooltip label={kind} {...CLIPPED_TOOLTIP}><td>{kind}</td></Tooltip>
        <Tooltip label={status} {...CLIPPED_TOOLTIP}><td><span className={css.badge}>{status}</span></td></Tooltip>
        <Tooltip label={row.dueText ?? row.dueLabel} {...CLIPPED_TOOLTIP}><td>{row.dueLabel}</td></Tooltip>
        <Tooltip label={row.updated} {...CLIPPED_TOOLTIP}><td>{row.updateLabel}</td></Tooltip>
        <Tooltip label={row.priorityLabel} {...CLIPPED_TOOLTIP}>
          <td data-tone={row.priorityTone}><span className={css.badge}>{row.priorityLabel}</span></td>
        </Tooltip>
        <td><button title={action} aria-label={action} onClick={() => void onToggle(row)}><Toggle size={16} /></button>
          <button title={t('action.edit')} aria-label={t('action.edit')} onClick={() =>{  edit(row.id) }}><Edit size={16} /></button>
          <button title={t('action.delete')} aria-label={t('action.delete')} onClick={() => void onRemove(row)}><Trash size={16} /></button></td>
      </tr>
    })}</tbody>
  </table>{!value.rows.length && <p>{value.empty ? t('grid.empty') : t('grid.emptyFiltered')}
    {!value.empty && <button onClick={() =>{  select({}) }}>{t('action.clearFilters')}</button>}</p>}</div>
}

function Recent({ value, edit }: Props) {
  const t = useLocaleText()
  return <><h3>{t('recent.title')}</h3><div className={css.recent}>{value.recent.map((row, i) => {
    const Icon = icons[row.kind]
    const due = row.note ?? t('recent.due', { due: row.dueLabel })
    return <button key={row.id} data-tone={['orange', 'blue', 'green'][i]} onClick={() =>{  edit(row.id) }}>
      <span className={css.icon}><Icon size={18} /></span>
      <Tooltip label={row.title} {...CLIPPED_TOOLTIP}><strong>{row.title}</strong></Tooltip>
      <Tooltip label={due} side="top" portal delayMs={150}>
        <span>{due}</span>
      </Tooltip>
      <small title={row.updated}>{t('recent.updated', { time: row.updateLabel, status: statusLabel(row.status, t) })}</small>
    </button>
  })}</div></>
}

/** 展示航宇员工待办，编辑期间保留未提交的表单内容。 */
export function Panel(props: Props) {
  const t = useLocaleText()
  const { value, state, busy, error, editing, edit, save } = props
  const row = value.rows.find(item => item.id === editing)
  const panelRef = useRef<HTMLElement>(null)
  const restoreScroll = useRef<{ x: number; y: number } | undefined>(undefined)
  const dragOrigin = useRef<{ x: number; y: number } | null>(null)
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 })
  useEffect(() => {
    const el = panelRef.current
    if (!el) return
    if (row) {
      restoreScroll.current = { x: el.scrollLeft, y: el.scrollTop }
      el.scrollLeft = 0
      el.scrollTop = 0
    } else if (restoreScroll.current) {
      el.scrollLeft = restoreScroll.current.x
      el.scrollTop = restoreScroll.current.y
      restoreScroll.current = undefined
    }
    setDragOffset({ x: 0, y: 0 })
    dragOrigin.current = null
    // 依赖行 id 而非行对象引用：数据刷新不会重置拖动偏移，只有弹窗开关才会。
  }, [row?.id])
  const startDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    dragOrigin.current = { x: event.clientX - dragOffset.x, y: event.clientY - dragOffset.y }
  }
  const moveDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!dragOrigin.current) return
    setDragOffset({ x: event.clientX - dragOrigin.current.x, y: event.clientY - dragOrigin.current.y })
  }
  const endDrag = () => { dragOrigin.current = null }
  return <section ref={panelRef} className={css.panel} aria-label={t('panel.title')} aria-busy={busy}>
    {error && !row && <p role="alert">{error}</p>}
    {state === 'failed' && <p role="alert">{t('panel.failed')}<button onClick={props.onRefresh}>{t('action.reload')}</button></p>}
    {state === 'loading' && <p>{t('panel.loading')}</p>}
    {state === 'ready' && <fieldset className={css.content} disabled={busy || !!row}>
      <Overview {...props} /><Grid {...props} />
      {!!value.recent.length && <Recent {...props} />}
      <footer><Tip size={18} />{t('panel.footer')}</footer>
    </fieldset>}
    {row && <form className={css.editor} role="dialog" aria-label={t('editor.title')} onSubmit={(event) => {
      event.preventDefault()
      const data = new FormData(event.currentTarget)
      const time = data.get('due')
      const title = data.get('title')
      const note = data.get('note')
      const priority = data.get('priority')
      if (priority !== '高' && priority !== '中' && priority !== '低' && priority !== ''
        && priority !== 'P0' && priority !== 'P1' && priority !== 'P2' && priority !== 'P3') return
      if (typeof time !== 'string' || typeof title !== 'string' || typeof note !== 'string') return
      const normalized = time.length === 16 ? `${time}:00` : time
      void save(row, { title, note: note || null,
        ...(priority === (row.priority ?? '') ? {} : { priority: priority || null }),
        ...(normalized === row.inputTime ? {} : { dueAt: time ? new Date(`${time}+08:00`).toISOString() : null }) })
    }}><div className={css.editorCard} style={{ transform: `translate(${dragOffset.x}px, ${dragOffset.y}px)` }}>
        <header className={css.editorHeader} onPointerDown={startDrag} onPointerMove={moveDrag}
          onPointerUp={endDrag} onPointerCancel={endDrag}>
          <strong>{t('editor.title')}</strong>
          <Grip size={14} />
        </header>
        <fieldset className={css.editorBody} disabled={busy}>
          <label>{t('column.title')}<input name="title" required maxLength={120} defaultValue={row.title} /></label>
          <label>{t('column.priority')}<select name="priority" defaultValue={row.priority ?? ''}>
            <option value="">{t('value.unset')}</option><option>P0</option><option>P1</option><option>P2</option><option>P3</option>
            <option value="高">{t('priority.high')}</option><option value="中">{t('priority.medium')}</option>
            <option value="低">{t('priority.low')}</option>
          </select></label>
          <label>{t('editor.note')}<textarea name="note" maxLength={500} defaultValue={row.note ?? ''} /></label>
          <label>{t('editor.due')}<input name="due" type="datetime-local" step="1" defaultValue={row.inputTime} /></label>
          {error && <p role="alert">{error}</p>}
          <button type="button" onClick={() =>{  edit() }}>{t('action.cancel')}</button><button type="submit">{busy ? t('action.saving') : t('action.save')}</button>
        </fieldset>
      </div></form>}
  </section>
}
