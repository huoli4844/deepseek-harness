/** 从少仕 Swagger 的业务表单请求契约中选择字段。 */
import catalog from './form-fields.json'
import { translateOntologyText } from '../ontology-i18n.ts'

interface FormContract { name: string; fields: string[] }
export const forms: Readonly<Record<string, FormContract | undefined>> = catalog
export function formContract(id: string) {
  const form = Object.hasOwn(forms, id) ? forms[id] : undefined
  return form === undefined ? undefined : { ...form, name: translateOntologyText(form.name) }
}

/** 返回当前语言下的业务表单名称。 */
export function formName(form: FormContract): string {
  return translateOntologyText(form.name)
}
