/** 读取 RDF/XML 中的显式 OWL 类、限制和 OWL-S 流程引用。 */
import type { Ontology, OntologyNode } from './model.ts'
import { readControl } from './control-source.ts'
import { readParameters } from './parameters-source.ts'

const rdf = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#'
const owl = 'http://www.w3.org/2002/07/owl#'
const rdfs = 'http://www.w3.org/2000/01/rdf-schema#'
const process = 'http://www.daml.org/services/owl-s/1.1/Process.owl#'
const resource = (e: Element) => e.getAttributeNS(rdf, 'resource') ?? ''
const about = (e: Element) => e.getAttributeNS(rdf, 'about') ?? (e.hasAttributeNS(rdf, 'ID') ? '#' + (e.getAttributeNS(rdf, 'ID') ?? '') : '')
const short = (uri: string) => uri.split(/[#/]/u).pop() || uri
const label = (e: Element) => Array.from(e.children).find(c => c.namespaceURI === rdfs && c.localName === 'label')?.textContent || short(about(e))
const nested = (e: Element, ns: string, name: string) => Array.from(e.getElementsByTagNameNS(ns, name))

/** 只解析文件内关系，不请求外部导入资源。 */
export function parseOntology(xml: string): Ontology {
  const root = new DOMParser().parseFromString(xml, 'application/xml').documentElement
  if (root.namespaceURI !== rdf || root.localName !== 'RDF') throw new Error('Invalid RDF/XML')
  const entries = Array.from(root.children).filter(e => about(e))
  const labels = new Map(entries.map(e => [about(e), label(e)]))

  const typed = (e: Element, ns: string, kind: string) =>
    (e.namespaceURI === ns && e.localName === kind) ||
    Array.from(e.children).some(c => c.namespaceURI === rdf && c.localName === 'type' && resource(c) === ns + kind)
  const classes = entries.filter(e => typed(e, owl, 'Class'))
  const resources = new Map(classes.map(e => [about(e), e]))
  for (const e of classes) labels.set(about(e), label(e))
  const flows = entries.filter(e => ['Process', 'CompositeProcess', 'AtomicProcess', 'SimpleProcess'].some(k => typed(e, process, k)))
  const flowIds = new Map(flows.map((e, i) => [about(e), i]))
  const classIds = new Map(classes.map((e, i) => [about(e), i]))
  const children = classes.map((): number[] => [])
  const classNodes = classes.map((e, i) => {
    const links: { target: number; predicate: string }[] = []
    const relations: string[] = []
    for (const edge of Array.from(e.children)) {
      const parent = classIds.get(resource(edge))
      if (edge.namespaceURI === rdfs && edge.localName === 'subClassOf' && parent !== undefined) children[parent]?.push(i)
      if (parent !== undefined) links.push({ target: parent, predicate: edge.localName })
      if (resource(edge)) relations.push(edge.localName + ' → ' + (labels.get(resource(edge)) ?? short(resource(edge))))
      for (const constraint of nested(edge, owl, 'Restriction')) {
        const prop = nested(constraint, owl, 'onProperty')[0]
        const filler = Array.from(constraint.children).find(c => ['someValuesFrom', 'allValuesFrom', 'hasValue'].includes(c.localName))
        const target = filler && classIds.get(resource(filler))
        if (prop && target !== undefined) links.push({ target, predicate: labels.get(resource(prop)) || short(resource(prop)) })
        relations.push(Array.from(constraint.children).map(c => labels.get(resource(c)) ?? (short(resource(c)) || c.textContent)).join(' → '))
      }
    }
    return { label: label(e), kind: 'Class', iri: about(e), links, children: children[i] ?? [], relations }
  })
  const flowNodes: OntologyNode[] = flows.map((e) => {
    const control = nested(e, process, 'composedOf')[0]?.firstElementChild
    const refs = nested(e, process, 'process').flatMap(c => flowIds.get(resource(c)) ?? [])
    return { iri: about(e), label: label(e), children: refs, ...readParameters(e, resources, labels), kind: control?.localName ?? 'Process', relations: [], ...(control ? { control: readControl(control, flowIds) } : {}) }
  })
  if (!classNodes.length && !flowNodes.length) throw new Error('No supported OWL resources')
  return { classes: classNodes, flows: flowNodes, objects: entries.filter(e => typed(e, owl, 'ObjectProperty')).length,
    data: entries.filter(e => typed(e, owl, 'DatatypeProperty')).length }
}
