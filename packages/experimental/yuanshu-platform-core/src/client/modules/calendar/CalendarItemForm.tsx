/** 日程固定页面编辑弹窗：字段来自个人日程契约，等待提交回执并保留失败输入，不读取接口或编造枚举。 */
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { WorkbenchModal } from '../../shared/BusinessFormModal.tsx'
import type { CalendarDraft, CalendarOption, FormState } from './calendar-model.ts'
import css from './calendar-form.module.css'
type WorkbenchT = PropsLocale<'yuanshu.workbench'>['t']
/** 表单与容器边界：页面仅传入草稿、真实日历及操作状态。 */
export interface CalendarItemFormProps {
  readonly t: WorkbenchT
  readonly form: FormState
  readonly draft: CalendarDraft
  readonly calendars: readonly CalendarOption[]
  readonly setDraft: (draft: CalendarDraft) => void
  readonly busy: boolean
  readonly uncertain?: boolean
  readonly error: string
  readonly onSave: () => void
  readonly onRemove: () => void
  readonly onClose: () => void
}
/** 删除单独确认；保存请求期间禁止关闭和重复点击，失败留在原弹窗。 */
export function CalendarItemForm({ t, form, draft, calendars, setDraft, busy, uncertain, error,
  onSave, onRemove, onClose }: CalendarItemFormProps) {
  if (!form) return null
  const deleting = form.kind === 'delete'
  return <WorkbenchModal open title={deleting ? '确认删除日程' : form.kind === 'add' ? '新增日程' : '编辑日程'}
    closeLabel={t('close')} onClose={onClose}
    footer={<>
      {form.kind === 'edit' && <Button variant="outline" disabled={busy || uncertain} onClick={onRemove}>删除</Button>}
      <Button variant="primary" disabled={busy || uncertain || !deleting && !calendars.length} onClick={onSave}>
        {busy ? '正在处理…' : deleting ? '确认删除' : '保存'}</Button>
      <Button disabled={busy} onClick={onClose}>取消</Button>
    </>}>
    {error && <p className={css.error} role="alert">{error}</p>}
    {deleting ? <p>确认删除「{draft.title}」？删除后将从后台移除。</p> : <fieldset className={css.fields} disabled={busy}>
      <label className={css.wide}>标题<input value={draft.title}
        onChange={(e) => { setDraft({ ...draft, title: e.target.value }) }} /></label>
      <label>所属日历<select value={draft.calendarId} onChange={(e) => { setDraft({ ...draft, calendarId: e.target.value }) }}>
        <option value="">请选择日历</option>{calendars.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
      </select></label>
      <label className={css.check}><input type="checkbox" checked={draft.allDay}
        onChange={(e) => { setDraft({ ...draft, allDay: e.target.checked }) }} />全天日程</label>
      <label>开始日期<input type="date" value={draft.date} onChange={(e) => { setDraft({ ...draft, date: e.target.value }) }} /></label>
      {!draft.allDay && <label>开始时间<input type="time" value={draft.time}
        onChange={(e) => { setDraft({ ...draft, time: e.target.value }) }} /></label>}
      <label>结束日期<input type="date" value={draft.endDate}
        onChange={(e) => { setDraft({ ...draft, endDate: e.target.value }) }} /></label>
      {!draft.allDay && <label>结束时间<input type="time" value={draft.endTime}
        onChange={(e) => { setDraft({ ...draft, endTime: e.target.value }) }} /></label>}
      <label className={css.wide}>地点<input value={draft.location}
        onChange={(e) => { setDraft({ ...draft, location: e.target.value }) }} /></label>
      <label className={css.wide}>说明<textarea rows={3} value={draft.description}
        onChange={(e) => { setDraft({ ...draft, description: e.target.value }) }} /></label>
      {draft.status && <p className={css.wide}>后台状态：{draft.status}</p>}
      {draft.recurrenceRule && <p className={css.wide}>重复规则：{draft.recurrenceRule}（保留后台原值）</p>}
      <p className={css.wide}>时间按北京时间填写与展示。未定义的状态及重复规则保留后台原值。</p>
      {!calendars.length && <p className={css.wide}>暂无可用日历，请先在后台创建个人日历。</p>}
    </fieldset>}
  </WorkbenchModal>
}
