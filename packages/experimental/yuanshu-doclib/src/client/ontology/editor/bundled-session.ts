/** 首次进入维护面板时才解压内置原文，同一次工作区浏览可以复用该会话。 */
import encoded from './default-source.json'
import { xmlDocument } from './xml.ts'
import type { FileSession } from './file-session.ts'

let cached: Promise<FileSession> | undefined
export function bundledSession(): Promise<FileSession> {
  cached ??= load().catch((error: unknown) => { cached = undefined; throw error })
  return cached
}

async function load(): Promise<FileSession> {
  const bytes = Uint8Array.from(atob(encoded), c => c.charCodeAt(0))
  const source = new Response(bytes).body
  if (!source) throw new Error('invalid')
  const xml = await new Response(source.pipeThrough(new DecompressionStream('gzip'))).text()
  return { xml, doc: xmlDocument(xml), name: '' }
}
