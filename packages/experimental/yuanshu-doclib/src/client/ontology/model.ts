/** 基于文件中声明的资源构建轻量索引，数组下标仅在同一份模型内有效。 */
export interface OntologyNode {
  readonly iri?: string
  readonly links?: readonly { readonly target: number; readonly predicate: string }[]
  readonly label: string
  readonly children: readonly number[]
  readonly kind: string
  readonly relations: readonly string[]
  readonly control?: Control
  readonly inputs?: readonly Parameter[]
  readonly outputs?: readonly Parameter[]
}

/** 类和流程各自维护层级，防止两种视图混用节点编号。 */
export interface Ontology {
  readonly flows: readonly OntologyNode[]
  readonly classes: readonly OntologyNode[]
  readonly objects: number
  readonly data: number
}

/** 每个控制结构保留其有序子项。判断按成立、否则排列，循环仅含循环体。 */
export interface Control {
  readonly kind: string
  readonly label: string
  readonly parts: readonly Control[]
  readonly target?: number
  readonly otherwise?: string
}

/** 输入输出保留本体关系的角色，供界面翻译。 */
export interface Parameter {
  readonly label: string
  readonly role: string
}
