/** 同一资源可能被多个父节点引用，展开和选中均按当前路径定位。 */
import type { OntologyNode } from './model.ts'
import type { DoclibT } from '../model.ts'
import css from './ontology.module.css'

interface TreeProps {
  readonly nodes: readonly OntologyNode[]
  readonly roots: readonly number[]
  readonly selected: string
  readonly expanded: ReadonlySet<string>
  readonly select: (path: number[]) => void
  readonly toggle: (key: string) => void
  readonly t: DoclibT
}

/** 仅渲染已展开分支，对循环引用在当前路径截断。 */
export function OntologyTree(props: TreeProps) {
  function branch(ids: readonly number[], parent: readonly number[]) {
    return [...new Set(ids)].filter(id => !parent.includes(id)).map((id) => {
      const node = props.nodes[id]
      if (!node) return null
      const path = [...parent, id]
      const key = path.join('/')
      const open = props.expanded.has(key)
      const expandable = node.children.some(child => !path.includes(child))
      return <li key={id}><div className={css.row} data-selected={props.selected === key}>
        {expandable ? <button title={props.t(open ? 'doclib.rail.collapse' : 'doclib.rail.expand')}
          aria-expanded={open} onClick={() => { props.toggle(key) }}>{open ? '⌄' : '›'}</button> : <span />}
        <button title={node.label} aria-current={props.selected === key} onClick={() => { props.select(path) }}>
          <i aria-hidden="true" />{node.label}</button>
      </div>{open && expandable && <ul>{branch(node.children, path)}</ul>}</li>
    })
  }
  return <ul className={css.tree}>{branch(props.roots, [])}</ul>
}
