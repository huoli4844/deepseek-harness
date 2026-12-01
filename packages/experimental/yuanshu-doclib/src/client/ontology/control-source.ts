/** 读取当前 OWL-S 构造的直接属性，避免把嵌套流程的条件提到父级。 */
import type { Control } from './model.ts'

const p = 'http://www.daml.org/services/owl-s/1.1/Process.owl#'
const list = 'http://www.daml.org/services/owl-s/1.1/generic/ObjectList.owl#'
const rdf = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#'
const direct = (e: Element, name: string, ns: string) =>
  Array.from(e.children).find(c => c.localName === name && c.namespaceURI === ns)

/** 沿 first/rest 保留执行次序和重复出现的步骤。 */
function members(element: Element): Element[] {
  const components = direct(element, 'components', p)
  if (!components) return []
  if (components.getAttributeNS(rdf, 'parseType') === 'Collection') return Array.from(components.children)
  const result: Element[] = []
  let cell = components.firstElementChild
  while (cell) {
    const item = direct(cell, 'first', list)?.firstElementChild
    if (item) result.push(item)
    cell = direct(cell, 'rest', list)?.firstElementChild ?? null
  }
  return result
}

/** 将顺序、条件、循环、输出与过程调用分别保存到随包索引及本地文件索引。 */
export function readControl(e: Element, ids: ReadonlyMap<string, number>): Control {
  const kind = e.localName
  const ordered = members(e)
  for (const key of ['then', 'else', 'whileProcess', 'untilProcess']) {
    const part = direct(e, key, p)?.firstElementChild
    if (part) ordered.push(part)
  }
  const condition = Array.from(e.children).find(c => c.namespaceURI === p && c.localName.endsWith('Condition'))?.firstElementChild
  const annotation = (name: string) => condition && direct(condition, name, 'http://cwopm.org/annotation#')?.textContent
  const label = annotation('conditionText') || direct(condition ?? e, 'label', 'http://www.w3.org/2000/01/rdf-schema#')?.textContent || ''
  const otherwise = annotation('otherwiseStateLabel')
  const target = ids.get(direct(e, 'process', p)?.getAttributeNS(rdf, 'resource') ?? '')
  return { kind, label, parts: ordered.map(c => readControl(c, ids)), ...(otherwise ? { otherwise } : {}),
    ...(target === undefined ? {} : { target }) }
}
