/** 在完整 RDF/XML 文档上定位并修改资源，未参与编辑的语句保留在原 DOM。 */
export const rdf = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#'
export const rdfs = 'http://www.w3.org/2000/01/rdf-schema#'
export const owl = 'http://www.w3.org/2002/07/owl#'
export const process = 'http://www.daml.org/services/owl-s/1.1/Process.owl#'
export const bindingNS = 'urn:starpivot:ontology:annotation#'
export const about = (e: Element) => e.getAttributeNS(rdf, 'about')
  ?? (e.hasAttributeNS(rdf, 'ID') ? '#' + (e.getAttributeNS(rdf, 'ID') ?? '') : '')
export const resource = (e?: Element) => e?.getAttributeNS(rdf, 'resource') ?? ''
export const direct = (e: Element, ns: string, name: string) =>
  Array.from(e.children).filter(c => c.namespaceURI === ns && c.localName === name)
export function find(doc: XMLDocument, iri: string) {
  return Array.from(doc.documentElement.children).find(e => about(e) === iri && e.localName !== 'Description')
    ?? Array.from(doc.documentElement.children).find(e => about(e) === iri)
}
export function append(e: Element, ns: string, name: string) {
  const child = e.ownerDocument.createElementNS(ns, name)
  e.appendChild(child)
  return child
}
export function literal(e: Element, ns: string, name: string, value: string) {
  const child = direct(e, ns, name)[0]
  if (child?.textContent === value || (!child && !value)) return
  if (!value) child?.remove()
  else (child ?? append(e, ns, name)).textContent = value
}
export function xmlDocument(xml: string) {
  const doc = new DOMParser().parseFromString(xml, 'application/xml')
  if (doc.documentElement.namespaceURI !== rdf || doc.documentElement.localName !== 'RDF') throw new Error('invalid')
  return doc
}
