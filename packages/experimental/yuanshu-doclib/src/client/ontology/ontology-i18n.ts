/** 资料中心本体模型与编辑数据的英文显示翻译；不改变 IRI、类型与索引引用。 */
import en from './ontology-en.json' with { type: 'json' }

const HAN = /[\u4e00-\u9fff]+/g
const DICT = en as Readonly<Record<string, string>>
const SKIP_KEYS = new Set(['iri', 'kind', 'links', 'predicate', 'role', 'children', 'target'])

let activeLocale = 'zh'

/** 同步当前语言，供非 React 数据模块按语言返回显示文本。 */
export function setOntologyLocale(locale: string): void {
  activeLocale = /^en(?:\b|-|_)/i.test(locale) ? 'en' : 'zh'
}

/** 当前本体数据是否使用英文显示。 */
export function ontologyUsesEnglish(): boolean {
  return activeLocale === 'en'
}

function tidy(value: string): string {
  return value
    .replace(/：/g, ': ')
    .replace(/，/g, ', ')
    .replace(/。/g, '. ')
    .replace(/；/g, '; ')
    .replace(/！/g, '! ')
    .replace(/？/g, '? ')
    .replace(/、/g, ', ')
    .replace(/（/g, ' (')
    .replace(/）/g, ') ')
    .replace(/[ \t]+([,.;:)])/g, '$1')
    .replace(/[ \t]{2,}/g, ' ')
}

/** 按当前语言翻译本体显示文本。 */
export function translateOntologyText(value: string): string {
  if (!ontologyUsesEnglish() || !/[\u4e00-\u9fff]/.test(value)) return value
  return tidy(value.replace(HAN, part => DICT[part] ?? part))
}

/** 递归翻译本体模型或字段数据中的显示文本，跳过标识与关系引用字段。 */
export function localizeOntologyData<T>(value: T): T {
  if (!ontologyUsesEnglish()) return value
  if (typeof value === 'string') return translateOntologyText(value) as T
  if (Array.isArray(value)) return value.map(item => localizeOntologyData(item)) as T
  if (value !== null && typeof value === 'object') {
    const output: Record<string, unknown> = {}
    for (const [key, item] of Object.entries(value)) {
      output[key] = SKIP_KEYS.has(key) ? item : localizeOntologyData(item)
    }
    return output as T
  }
  return value
}
