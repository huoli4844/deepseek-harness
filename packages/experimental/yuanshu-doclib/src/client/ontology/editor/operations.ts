/** 节点编辑及候选关联操作，仅在当前资源上应用单笔修改。 */
import { randomUUID } from '@deepseek-ai/dsh-util-crypto'
import { about, append, bindingNS, direct, find, literal, owl, process, rdf, rdfs, resource } from './xml.ts'

import { formContract } from './form-source.ts'
import { editRestriction, type OpmEdit } from './opm.ts'

export interface Binding {
  readonly id: string
  readonly source: 'knowledge' | 'api' | 'form'
  readonly direction?: 'input' | 'output' | undefined
  readonly reference: string
  readonly intent?: 'exists' | 'generate' | undefined
  readonly purpose: string
  readonly version: string
  readonly clause?: { readonly path: string; readonly hash: string; readonly updatedAt: string; readonly tenant: string } | undefined
  readonly resultField?: string | undefined
  readonly target: string
}
export interface Signature {
  readonly key: string
  readonly direction: 'hasInput' | 'hasOutput'
  readonly label: string
  readonly type: string
  readonly description: string
}
export type Edit = OpmEdit | { kind: 'node'; label: string; description: string }
  | { kind: 'parameter'; value: Signature; remove?: boolean }
  | { kind: 'binding'; value: Binding; remove?: boolean }

export function bindings(node: Element): Binding[] {
  return direct(node, bindingNS, 'binding').map(e => JSON.parse(e.textContent) as Binding)
}
export function signatures(node: Element): Signature[] {
  return (['hasInput', 'hasOutput'] as const).flatMap(direction => direct(node, process, direction).map((edge) => {
    const param = edge.firstElementChild ?? find(node.ownerDocument, resource(edge))
    const key = resource(edge) || (param && about(param)) || ''
    return { direction, key, label: param && direct(param, rdfs, 'label')[0]?.textContent || key,
      type: param && direct(param, process, 'parameterType')[0]?.textContent || '',
      description: param && direct(param, rdfs, 'comment')[0]?.textContent || '' }
  }))
}

function editSignature(node: Element, v: Signature, remove: boolean) {
  const edges = [...direct(node, process, 'hasInput'), ...direct(node, process, 'hasOutput')]
  const edge = v.key ? edges.find(e => (resource(e) || (e.firstElementChild && about(e.firstElementChild))) === v.key) : undefined
  if (v.key && !edge) throw new Error('missing')
  const old = edge?.firstElementChild ?? (edge && find(node.ownerDocument, v.key))
  // 内嵌定义在解除引用时提升到根节点，其他资源仍可通过 IRI 引用它。
  if (edge?.firstElementChild) node.ownerDocument.documentElement.appendChild(edge.firstElementChild)
  edge?.remove()
  if (remove) return
  if (!v.label.trim() || !/^(?:[a-z][a-z0-9+.-]*:|#)\S+$/iu.test(v.type.trim())) throw new Error('invalid')
  // 编辑共享定义时复制到独立资源，使其他过程的签名保持有效。
  const shared = old && Array.from(node.ownerDocument.getElementsByTagName('*')).some(e => resource(e) === v.key)
  const sameKind = old?.namespaceURI === process && old.localName === (v.direction === 'hasInput' ? 'Input' : 'Output')
  const reuse = old && !shared && sameKind
  const iri = reuse ? v.key : 'urn:uuid:' + randomUUID()
  const param = reuse ? old : append(node.ownerDocument.documentElement, process, v.direction === 'hasInput' ? 'Input' : 'Output')
  if (!reuse && old) for (const c of Array.from(old.children)) param.appendChild(c.cloneNode(true))
  if (!reuse) param.setAttributeNS(rdf, 'rdf:about', iri)
  literal(param, rdfs, 'label', v.label.trim())
  literal(param, rdfs, 'comment', v.description)
  literal(param, process, 'parameterType', v.type.trim())
  direct(param, process, 'parameterType')[0]?.setAttributeNS(rdf, 'rdf:datatype', 'http://www.w3.org/2001/XMLSchema#anyURI')
  append(node, process, v.direction).setAttributeNS(rdf, 'rdf:resource', iri)
  if (iri !== v.key && v.key) {
    for (const annotation of direct(node, bindingNS, 'binding')) {
      const value = JSON.parse(annotation.textContent) as Binding
      if (value.target === v.key) annotation.textContent = JSON.stringify({ ...value, target: iri, direction: v.direction === 'hasInput' ? 'input' : 'output' })
    }
  }
}

export function applyEdit(node: Element, edit: Edit) {
  if (edit.kind === 'opm') {
    if (bindings(node).some(b => b.target === edit.key)) throw new Error('linked')
    editRestriction(node, edit)
  } else if (edit.kind === 'node') {
    if (!edit.label.trim()) throw new Error('invalid')
    literal(node, rdfs, 'label', edit.label.trim())
    literal(node, rdfs, 'comment', edit.description)
  } else if (edit.kind === 'parameter') {
    if (edit.remove && bindings(node).some(b => b.target === edit.value.key)) throw new Error('linked')
    editSignature(node, edit.value, Boolean(edit.remove))
  } else {
    const v = edit.value
    const old = direct(node, bindingNS, 'binding').find(e => (JSON.parse(e.textContent) as Binding).id === v.id)
    if (edit.remove) { old?.remove(); return }
    if (v.source === 'form' && !formContract(v.reference)?.fields.includes(v.resultField ?? '')) throw new Error('invalid')
    if (!v.reference.trim() || !v.purpose.trim()) throw new Error('invalid')
    if (!find(node.ownerDocument, bindingNS + 'binding')) {
      append(node.ownerDocument.documentElement, owl, 'AnnotationProperty').setAttributeNS(rdf, 'rdf:about', bindingNS + 'binding')
    }
    ;(old ?? append(node, bindingNS, 'binding')).textContent = JSON.stringify(v)
  }
}
