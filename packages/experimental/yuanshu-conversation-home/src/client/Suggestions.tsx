/** 新对话建议展示；只消费分组和点击回调，不查询数据或执行后台动作。 */
import { useLocaleText } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { Suggestion } from './model.ts'
import type { SuggestionGroup } from './model.ts'
import css from './suggestions.module.css'

/** 分组标题圆点按组区分状态色；提醒卡描边在组内按条目轮换，保证相邻卡片颜色不同。 */
const GROUP_DOTS: Record<SuggestionGroup['id'], string | undefined> = {
  common: css.dotBusiness, reminders: css.dotWarn, team: css.dotInfo,
}
const REMINDER_ACCENTS: readonly (string | undefined)[] = [css.reminderWarn, css.reminderError, css.reminderInfo]

/** 提醒卡描边色按条目顺序在三种状态色间轮换。 */
function reminderAccent(index: number): string | undefined {
  switch (index % REMINDER_ACCENTS.length) {
    case 0: return REMINDER_ACCENTS[0]
    case 1: return REMINDER_ACCENTS[1]
    default: return REMINDER_ACCENTS[2]
  }
}

type SelectProps = { readonly onSelect: (prompt: string) => void }

/** 普通建议卡：问题在上并截断，悬停显示完整文字；带圆点的场景标签在下。 */
function Card({ item, onSelect }: { readonly item: Suggestion } & SelectProps) {
  return <button type="button" className={css.card} title={item.prompt} onClick={() => { onSelect(item.prompt) }}>
    <span className={css.prompt}>{item.prompt}</span>
    <span className={css.label}>
      <span className={`${css.dot} ${css.dotBusiness}`} aria-hidden="true" />
      {item.label}
    </span>
  </button>
}

/** 提醒卡：场景标签在上，问题加粗在下并截断，悬停显示完整文字；左侧描边使用轮换状态色。 */
function Reminder({ item, accent, onSelect }: {
  readonly item: Suggestion
  readonly accent: string | undefined
} & SelectProps) {
  return <button type="button" className={`${css.reminder} ${accent}`} title={item.prompt}
    onClick={() => { onSelect(item.prompt) }}>
    <span className={css.tag}>{item.label}</span>
    <span className={css.prompt}>{item.prompt}</span>
  </button>
}

/** 短话题胶囊，只显示话题文字。 */
function Chip({ item, onSelect }: { readonly item: Suggestion } & SelectProps) {
  return <button type="button" className={css.chip} onClick={() => { onSelect(item.prompt) }}>{item.label}</button>
}

/** 三组可点击的提问入口，文字和材料跟随宿主主题。 */
export function Suggestions({ groups, onSelect }: {
  readonly groups: readonly SuggestionGroup[]
  readonly onSelect: (prompt: string) => void
}) {
  const t = useLocaleText()
  return <section className={css.root} aria-label={t('home.region')}>
    {groups.map(group => <section className={css.group} key={group.id}
      aria-label={group.title ?? undefined} aria-labelledby={group.title ? `yuanshu-home-${group.id}` : undefined}>
      {group.title && <h2 className={css.heading} id={`yuanshu-home-${group.id}`}>
        <span className={`${css.dot} ${GROUP_DOTS[group.id]}`} aria-hidden="true" />
        {group.title}
      </h2>}
      <div className={group.id === 'team' ? css.chips : group.id === 'reminders' ? css.reminders : css.cards}>
        {group.items.map((item, index) => group.id === 'team'
          ? <Chip item={item} onSelect={onSelect} key={item.id} />
          : group.id === 'reminders'
            ? <Reminder item={item} accent={reminderAccent(index)} onSelect={onSelect} key={item.id} />
            : <Card item={item} onSelect={onSelect} key={item.id} />)}
      </div>
    </section>)}
  </section>
}
