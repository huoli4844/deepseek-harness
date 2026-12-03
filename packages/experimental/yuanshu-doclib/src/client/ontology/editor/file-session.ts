/** 使用原生选择器授予的单文件句柄，独占暂存写入后重新读取。 */
import { parseOntology } from '../source.ts'
import { applyEdit, type Edit } from './operations.ts'
import { find, xmlDocument } from './xml.ts'

export interface WritableHandle {
  readonly name: string
  getFile(): Promise<File>
  createWritable(options: { mode: 'exclusive' }): Promise<FileSystemWritableFileStream>
}
declare global {
  interface Window {
    showOpenFilePicker?: (options: {
      multiple: boolean
      types: { description: string; accept: Record<string, string[]> }[] }) => Promise<WritableHandle[]>
  }
}
export interface FileSession {
  readonly xml: string
  readonly doc: XMLDocument
  readonly name: string
  readonly handle?: WritableHandle | undefined
}
export async function saveEdit(session: FileSession, iri: string, edit: Edit) {
  const handle = session.handle
  if (!handle) throw new Error('readonly')
  const doc = xmlDocument(session.xml)
  const node = find(doc, iri)
  if (!node) throw new Error('missing')
  applyEdit(node, edit)
  const xml = new XMLSerializer().serializeToString(doc)
  const model = parseOntology(xml)
  const stream = await handle.createWritable({ mode: 'exclusive' })
  try {
    if (await (await handle.getFile()).text() !== session.xml) throw new Error('conflict')
    await stream.write(xml)
    if (await (await handle.getFile()).text() !== session.xml) throw new Error('conflict')
    await stream.close()
  } catch (error) {
    await stream.abort().catch(() => undefined)
    throw error
  }
  if (await (await handle.getFile()).text() !== xml) throw new Error('verify')
  return { session: { ...session, xml, doc }, model }
}
