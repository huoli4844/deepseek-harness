/** 本体流程与企业图谱数据的英文运行时翻译：仅替换显示文本，保留标识与关系引用。 */
import en from './ontology-en.json' with { type: 'json' }

const HAN = /[\u4e00-\u9fff]+/g
const DICT = en as Readonly<Record<string, string>>

/** 按当前语言构造本体数据文本翻译函数；英文以外的语言保持原文。 */
export function ontologyTextTranslator(locale: string): (value: string) => string {
  if (!/^en(?:\b|-|_)/i.test(locale)) return value => value
  return (value: string) => {
    if (!/[\u4e00-\u9fff]/.test(value)) return value
    return value.replace(HAN, part => DICT[part] ?? part)
  }
}

/** 翻译图谱或流程数据对象中的显示文本。 */
export function translateOntologyValue<T>(value: T, translate: (value: string) => string): T {
  if (typeof value === 'string') return translate(value) as T
  if (Array.isArray(value)) return value.map(item => translateOntologyValue(item, translate)) as T
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, translateOntologyValue(item, translate)])) as T
  }
  return value
}
