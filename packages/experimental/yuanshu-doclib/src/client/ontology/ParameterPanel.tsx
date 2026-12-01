/** 节点属性面板随当前选择切换，在查看参数时保留主流程。 */
import type { DoclibT } from '../model.ts'
import type { OntologyNode } from './model.ts'
import css from './ontology.module.css'

const roles = ['tool', 'generated', 'affected', 'agent', 'consumed', 'paramInput', 'output'] as const

/** 按签名方向分别列出对象及其业务角色。 */
export function ParameterPanel({ node, close, t }: { readonly node: OntologyNode; readonly close: () => void; readonly t: DoclibT }) {
  return <aside className={css.parameters} aria-label={node.label}>
    <header><strong>{node.label}</strong><button title={t('doclib.detail.close')} aria-label={t('doclib.detail.close')} onClick={close}>×</button></header>
    {!node.inputs?.length && !node.outputs?.length ? <p>{t('doclib.owl.noParameters')}</p> : (['inputs', 'outputs'] as const).map(key => <section key={key}><strong>{t(`doclib.owl.${key}`)}</strong>
      {node[key]?.length ? node[key].map(p => <div className={css.parameter} key={p.role + p.label}>
        {p.label}<small>{t(`doclib.owl.${roles.find(role => role === p.role) ?? 'undeclared'}`)}</small></div>) : <p>{t('doclib.owl.undeclared')}</p>}
    </section>)}
  </aside>
}
