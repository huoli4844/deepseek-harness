/** OPM 参数通过业务类上的存在量词约束定义，可由多个过程共用。 */
import { about, direct, find, owl, rdf, rdfs, resource } from './xml.ts'

const ns = 'https://w3id.org/opm/iso19450#'
const roles = ['hasInstrument', 'hasAgent', 'consumes', 'affects', 'yields'] as const
export function restrictions(node: Element) {
  const link = Array.from(node.children).find(e => e.localName === 'businessProcess')
  const owner = find(node.ownerDocument, resource(link))
  if (!link || !owner) return []
  return direct(owner, rdfs, 'subClassOf').flatMap((edge) => {
    const rule = direct(edge, owl, 'Restriction')[0]
    if (!rule) return []
    const property = direct(rule, owl, 'onProperty')[0]
    const filler = direct(rule, owl, 'someValuesFrom')[0]
    const role = roles.find(name => ns + name === resource(property))
    if (!role || !property || !filler) return []
    const iri = resource(filler)
    return [{ key: JSON.stringify([about(owner), role, iri]), edge, property, filler, role, iri }]
  })
}
export interface OpmEdit { kind: 'opm'; key: string; role: string; iri: string; remove?: boolean }
export function editRestriction(node: Element, edit: OpmEdit) {
  const item = restrictions(node).find(v => v.key === edit.key)
  if (!item) throw new Error('missing')
  if (edit.remove) { item.edge.remove(); return }
  if (!roles.some(r => r === edit.role) || !find(node.ownerDocument, edit.iri)) throw new Error('invalid')
  item.property.setAttributeNS(rdf, 'rdf:resource', ns + edit.role)
  item.filler.setAttributeNS(rdf, 'rdf:resource', edit.iri)
}
