/** 新对话建议展示；只消费分组和点击回调，不查询数据或执行后台动作。 */
import type { SuggestionGroup } from './model.ts'
import css from './suggestions.module.css'

/** 三组可点击的提问入口，文字和材料跟随宿主主题。 */
export function Suggestions({ groups, onSelect }: {
  readonly groups: readonly SuggestionGroup[]
  readonly onSelect: (prompt: string) => void
}) {
  return <section className={css.root} aria-label="新对话建议">
    {groups.map(group => <section className={css.group} key={group.id} aria-labelledby={`yuanshu-home-${group.id}`}>
      <h2 className={css.heading} id={`yuanshu-home-${group.id}`}>{group.title}</h2>
      <div className={group.id === 'team' ? css.chips : group.id === 'reminders' ? css.reminders : css.cards}>
        {group.items.map(item => <button type="button" key={item.id}
          className={group.id === 'team' ? css.chip : group.id === 'reminders' ? css.reminder : css.card}
          onClick={() => { onSelect(item.prompt) }}>
          {group.id === 'team' ? item.label : <>
            <span className={css.prompt}>{item.prompt}</span>
            <span className={css.label}>{item.label}</span>
          </>}
        </button>)}
      </div>
      <p className={css.note}>{group.note}</p>
    </section>)}
  </section>
}
