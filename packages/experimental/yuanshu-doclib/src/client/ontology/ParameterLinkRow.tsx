/** 每个参数独立展示其绑定来源，按参数标识和方向定位维护入口。 */
import { IconLinkOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { DoclibT } from '../model.ts'
import type { Binding } from './editor/operations.ts'
import type { ParameterTarget } from './editor/parameter-links.ts'
import css from './ontology.module.css'

interface Props {
  target: ParameterTarget
  links: readonly Binding[]
  open: (target: ParameterTarget) => void
  selected?: boolean
  t: DoclibT
}
export function ParameterLinkRow({ target, links, open, selected, t }: Props) {
  const title = t('owlEdit.binding') + ' · ' + t(`owlEdit.${target.direction}`) + ' · ' + target.label
  return <div className={css.parameter}>
    <button type="button" aria-pressed={selected} onClick={() => { open(target) }}>{target.label}</button>
    <small>{t(target.role)}</small>
    <button type="button" className={css.linkControl} title={title} aria-label={title} onClick={() => { open(target) }}>
      <IconLinkOutlineRegular size={16} />
    </button>
    {links.filter(link => link.target === target.key && (!link.direction || link.direction === target.direction)).map(link =>
      <div key={link.id} className={css.linkSummary}>
        {t(link.intent ? `owlEdit.${link.intent}` : `owlEdit.${link.source}`)} · {link.purpose} · {link.reference}
        {link.resultField && ' · ' + link.resultField}
      </div>)}
  </div>
}
