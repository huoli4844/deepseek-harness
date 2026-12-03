/** 从少仕 Swagger 的业务表单请求契约中选择字段。 */
import catalog from './form-fields.json'

interface FormContract { name: string; fields: string[] }
export const forms: Readonly<Record<string, FormContract | undefined>> = catalog
export function formContract(id: string) {
  return Object.hasOwn(forms, id) ? forms[id] : undefined
}
