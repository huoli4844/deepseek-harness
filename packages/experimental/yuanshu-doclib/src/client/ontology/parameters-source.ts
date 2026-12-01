/** 从流程签名与绑定业务类的 OPM 约束读取输入、输出。 */
import type { Parameter } from './model.ts'

const rdf = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#'
const owl = 'http://www.w3.org/2002/07/owl#'
const opm = 'https://w3id.org/opm/iso19450#'
const process = 'http://www.daml.org/services/owl-s/1.1/Process.owl#'
const ref = (e?: Element) => e?.getAttributeNS(rdf, 'resource') ?? ''

/** 流程以 businessProcess 的资源标识关联业务类，同名流程不会相互串用参数。 */
export function readParameters(flow: Element, entries: ReadonlyMap<string, Element>, labels: ReadonlyMap<string, string>) {
  const inputs: Parameter[] = []
  const outputs: Parameter[] = []
  const add = (items: Parameter[], role: Parameter['role'], uri: string) => {
    const label = labels.get(uri) || uri.split(/[/#]/u).pop()
    if (label && !items.some(p => p.role === role && p.label === label)) items.push({ label, role })
  }
  for (const e of Array.from(flow.children)) {
    if (e.namespaceURI === process && ['hasInput', 'hasOutput'].includes(e.localName)) {
      const input = e.localName === 'hasInput'
      add(input ? inputs : outputs, input ? 'paramInput' : 'output', ref(e) || e.firstElementChild?.getAttributeNS(rdf, 'about') || '')
    }
    if (e.localName !== 'businessProcess') continue
    const business = entries.get(ref(e))
    for (const restriction of Array.from(business?.getElementsByTagNameNS(owl, 'Restriction') ?? [])) {
      const property = ref(restriction.getElementsByTagNameNS(owl, 'onProperty')[0])
      const target = ref(restriction.getElementsByTagNameNS(owl, 'someValuesFrom')[0])
      if (property === opm + 'hasInstrument') add(inputs, 'tool', target)
      if (property === opm + 'hasAgent') add(inputs, 'agent', target)
      if (property === opm + 'consumes') add(inputs, 'consumed', target)
      if (property === opm + 'yields') add(outputs, 'generated', target)
      if (property === opm + 'affects') {
        add(inputs, 'affected', target)
        add(outputs, 'affected', target)
      }
    }
  }
  return { inputs, outputs }
}
