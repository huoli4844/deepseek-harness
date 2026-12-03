/** OWL-S 签名与 OPM 对象角色确定输入输出，受影响对象同时出现在两侧。 */
import type { Control } from '../model.ts'
import { restrictions } from './opm.ts'
import { signatures } from './operations.ts'

export type Direction = 'input' | 'output'
export interface ParameterTarget {
  role: `owlEdit.${Direction | 'hasInstrument' | 'hasAgent' | 'consumes' | 'affects' | 'yields'}`
  key: string
  label: string
  direction: Direction
}
export function parameterTargets(node: Element, label: (iri: string) => string): ParameterTarget[] {
  const targets: ParameterTarget[] = signatures(node).map(p => ({
    key: p.key, label: p.label, role: p.direction === 'hasInput' ? 'owlEdit.input' : 'owlEdit.output', direction: p.direction === 'hasInput' ? 'input' : 'output',
  }))
  for (const item of restrictions(node)) {
    const value = { role: `owlEdit.${item.role}` as const, key: item.key, label: label(item.iri) }
    if (item.role !== 'yields') targets.push({ ...value, direction: 'input' })
    if (item.role === 'yields' || item.role === 'affects') targets.push({ ...value, direction: 'output' })
  }
  return targets
}

/** 只在明确的顺序结构内提示相邻调用。重复调用无法区分位置时保留画布提示。 */
export function adjacentSteps(control: Control | undefined, selected: number) {
  const matches: { before: number | undefined; after: number | undefined }[] = []
  function visit(part: Control, before?: number, after?: number) {
    if (part.target === selected) matches.push({ before, after })
    part.parts.forEach((child, index) => {
      if (part.kind === 'Sequence') visit(child, part.parts[index - 1]?.target, part.parts[index + 1]?.target)
      else visit(child)
    })
  }
  if (control) visit(control)
  return matches.length === 1 ? matches[0] : undefined
}
