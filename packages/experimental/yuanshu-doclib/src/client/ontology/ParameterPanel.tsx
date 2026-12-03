/** 节点属性面板随当前选择切换，在查看参数时保留主流程。 */
import type { DoclibT } from '../model.ts'
import type { OntologyNode } from './model.ts'
import type { Binding } from './editor/operations.ts'
import type { ParameterTarget } from './editor/parameter-links.ts'
import { ParameterLinkRow } from './ParameterLinkRow.tsx'
import css from './ontology.module.css'

const roles = ['tool', 'generated', 'affected', 'agent', 'consumed', 'paramInput', 'output'] as const

/** 按签名方向分别列出对象及其业务角色。 */
interface Props {
  node: OntologyNode
  close: () => void
  t: DoclibT
  targets?: readonly ParameterTarget[] | undefined
  links?: readonly Binding[]
  open?: (target: ParameterTarget) => void
}
export function ParameterPanel({ node, close, t, targets, links = [], open }: Props) {
  return <aside className={css.parameters} aria-label={node.label}>
    <header><strong>{node.label}</strong><button title={t('doclib.detail.close')} aria-label={t('doclib.detail.close')} onClick={close}>×</button></header>
    {!node.inputs?.length && !node.outputs?.length ? <p>{t('doclib.owl.noParameters')}</p> : (['inputs', 'outputs'] as const).map(key => <section key={key}><strong>{t(`doclib.owl.${key}`)}</strong>
      {targets && open && targets.some(v => v.direction === (key === 'inputs' ? 'input' : 'output'))
        ? targets.filter(v => v.direction === (key === 'inputs' ? 'input' : 'output')).map(v =>
          <ParameterLinkRow key={v.key} target={v} t={t} links={links} open={open} />)
        : node[key]?.length ? node[key].map(p => <div className={css.parameter} key={p.role + p.label}>
          {p.label}<small>{t(`doclib.owl.${roles.find(role => role === p.role) ?? 'undeclared'}`)}</small></div>) : <p>{t('doclib.owl.undeclared')}</p>}
    </section>)}
  </aside>
}
