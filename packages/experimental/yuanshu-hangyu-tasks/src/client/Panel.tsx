/** 航宇待办内容区，只渲染清单快照和操作入口，不访问存储。 */
import { useEffect, useRef, useState } from 'react'
import { IconChecklistOutlineRegular as List,
  IconUsersOutlineRegular as People, IconWarningTriangleOutlineRegular as Risk,
  IconListPenOutlineRegular as File, IconRefreshOutlineRegular as Refresh,
  IconPinOutlineRegular as Pin, IconLightOutlineRegular as Tip,
  IconCheckCircleOutlineRegular as Check, IconTrashOutlineRegular as Trash,
  IconEditOutlineRegular as Edit, IconChevronRightOutlineRegular as Grip,
  Tooltip } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { HangyuTodoItem, HangyuTodoPatch, Selection } from './model.ts'
import { kinds, statuses, type TodoViewModel } from './viewmodel.ts'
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
const columns = [['title', '事项名称'], ['kind', '事项类型'], ['status', '当前状态'],
  ['dueAt', '截止时间'], ['updatedAt', '最近更新'], ['priority', '优先级']] as const

function Overview({ value, select }: Props) {
  const { selection } = value
  return <>
    <div className={css.filters}>
      <div><strong>事项状态</strong>{statuses.map(status => <button key={status} aria-pressed={value.status === status}
        onClick={() =>{  select({ ...selection, status }) }}>{status}</button>)}</div>
      <div><strong title="按标题与备注中的关键词归类">事项类型</strong>{kinds.map((kind) => {
        const Icon = icons[kind]
        return <button key={kind} aria-pressed={selection.kind === kind}
          onClick={() =>{  select({ ...selection, kind: selection.kind === kind ? '' : kind }) }}><Icon size={16} />{kind}</button>
      })}</div>
    </div>
    <div className={css.cards}>{value.cards.map((card, index) => {
      const Icon = metrics[index] ?? List
      return <article key={card.label} data-tone={card.tone}>
        <span className={css.icon}><Icon size={22} /></span><strong>{card.label}</strong>
        <b>{card.count} 项</b><small>{card.detail}</small>
      </article>
    })}</div>
  </>
}

function Grid({ value, select, widths, resize, onToggle, onRemove, edit, onRefresh }: Props) {
  const { selection } = value
  const titleWidth = widths[0] ?? 0
  const minWidth = (titleWidth > 0 ? titleWidth : 220) + widths.slice(1).reduce((sum, width) => sum + width, 112)
  return <div className={css.scroll}><table style={{ minWidth }}>
    <colgroup>{columns.map(([key], i) => (
      <col key={key} style={i === 0 && titleWidth <= 0 ? undefined : { width: widths[i] }} />
    ))}<col style={{ width: 112 }} /></colgroup>
    <thead><tr>{columns.map(([key, label], i) => {
      const active = selection.sort === key
      return <th key={key} aria-sort={active ? selection.descending ? 'descending' : 'ascending' : 'none'}>
        <button onClick={() =>{  select({ ...selection, sort: key, descending: active && !selection.descending }) }}>
          {label}{active && (selection.descending ? ' ↓' : ' ↑')}</button>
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
    })}<th>操作<button title="刷新" aria-label="刷新" onClick={onRefresh}><Refresh size={14} /></button></th></tr></thead>
    <tbody>{value.rows.map((row) => {
      const Icon = icons[row.kind]
      const action = row.done ? '恢复未完成' : '标记完成'
      const Toggle = row.done ? Refresh : Check
      return <tr key={row.id} data-tone={row.tone}>
        <Tooltip label={[row.title, row.note].filter(Boolean).join('\n')} {...CLIPPED_TOOLTIP}>
          <td><div className={css.name}>
            <span className={css.icon}><Icon size={16} /></span><strong>{row.title}</strong></div></td>
        </Tooltip>
        <Tooltip label={row.kind} {...CLIPPED_TOOLTIP}><td>{row.kind}</td></Tooltip>
        <Tooltip label={row.status} {...CLIPPED_TOOLTIP}><td><span className={css.badge}>{row.status}</span></td></Tooltip>
        <Tooltip label={row.dueText ?? row.dueLabel} {...CLIPPED_TOOLTIP}><td>{row.dueLabel}</td></Tooltip>
        <Tooltip label={row.updated} {...CLIPPED_TOOLTIP}><td>{row.updateLabel}</td></Tooltip>
        <Tooltip label={row.priorityLabel} {...CLIPPED_TOOLTIP}>
          <td data-tone={row.priorityTone}><span className={css.badge}>{row.priorityLabel}</span></td>
        </Tooltip>
        <td><button title={action} aria-label={action} onClick={() => void onToggle(row)}><Toggle size={16} /></button>
          <button title="编辑待办" aria-label="编辑待办" onClick={() =>{  edit(row.id) }}><Edit size={16} /></button>
          <button title="删除待办" aria-label="删除待办" onClick={() => void onRemove(row)}><Trash size={16} /></button></td>
      </tr>
    })}</tbody>
  </table>{!value.rows.length && <p>{value.empty ? '暂无待办事项。' : '没有符合筛选条件的事项。'}
    {!value.empty && <button onClick={() =>{  select({}) }}>清除筛选</button>}</p>}</div>
}

function Recent({ value, edit }: Props) {
  return <><h3>最近关注</h3><div className={css.recent}>{value.recent.map((row, i) => {
    const Icon = icons[row.kind]
    return <button key={row.id} data-tone={['orange', 'blue', 'green'][i]} onClick={() =>{  edit(row.id) }}>
      <span className={css.icon}><Icon size={18} /></span>
      <Tooltip label={row.title} {...CLIPPED_TOOLTIP}><strong>{row.title}</strong></Tooltip>
      <Tooltip label={row.note ?? `截止时间　${row.dueLabel}`} side="top" portal delayMs={150}>
        <span>{row.note ?? `截止时间　${row.dueLabel}`}</span>
      </Tooltip>
      <small title={row.updated}>{row.updateLabel} 更新 · {row.status}</small>
    </button>
  })}</div></>
}

/** 展示航宇员工待办，编辑期间保留未提交的表单内容。 */
export function Panel(props: Props) {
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
  return <section ref={panelRef} className={css.panel} aria-label="待办事项" aria-busy={busy}>
    {error && !row && <p role="alert">{error}</p>}
    {state === 'failed' && <p role="alert">待办事项读取失败。<button onClick={props.onRefresh}>重新加载</button></p>}
    {state === 'loading' && <p>正在读取待办事项…</p>}
    {state === 'ready' && <fieldset className={css.content} disabled={busy || !!row}>
      <Overview {...props} /><Grid {...props} />
      {!!value.recent.length && <Recent {...props} />}
      <footer><Tip size={18} />事项类型按标题和备注归类，再次点击可取消筛选。点击铅笔可编辑待办。</footer>
    </fieldset>}
    {row && <form className={css.editor} role="dialog" aria-label="编辑待办" onSubmit={(event) => {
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
          <strong>编辑待办</strong>
          <Grip size={14} />
        </header>
        <fieldset className={css.editorBody} disabled={busy}>
          <label>事项名称<input name="title" required maxLength={120} defaultValue={row.title} /></label>
          <label>优先级<select name="priority" defaultValue={row.priority ?? ''}>
            <option value="">未设置</option><option>P0</option><option>P1</option><option>P2</option><option>P3</option>
            <option>高</option><option>中</option><option>低</option>
          </select></label>
          <label>备注<textarea name="note" maxLength={500} defaultValue={row.note ?? ''} /></label>
          <label>截止时间（北京时间）<input name="due" type="datetime-local" step="1" defaultValue={row.inputTime} /></label>
          {error && <p role="alert">{error}</p>}
          <button type="button" onClick={() =>{  edit() }}>取消</button><button type="submit">{busy ? '保存中…' : '保存'}</button>
        </fieldset>
      </div></form>}
  </section>
}
