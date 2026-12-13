/** 有界 DOCX 占位符解析与替换；保留包内排版资源，不执行模板指令或外部链接。 */
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { DocumentError, slotValues, type TemplateSlot } from '../../business-forms/project-document-model.ts'

const LIMIT = 32 * 1024 * 1024
const part = /^word\/(?:document|header\d+|footer\d+|footnotes|endnotes)\.xml$/u
const placeholder = /\{\{\s*([^{}\r\n]{1,80}?)\s*\}\}/gu

function decode(value: string): string {
  return value.replace(/&(?:amp|lt|gt|quot|apos);|&#(?:x[\da-fA-F]+|\d+);/gu, (entity) => {
    const named: Readonly<Record<string, string>> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&apos;': "'" }
    if (named[entity] !== undefined) return named[entity]
    const number = entity.startsWith('&#x') ? parseInt(entity.slice(3, -1), 16) : Number(entity.slice(2, -1))
    return number > 0 && number <= 0x10ffff ? String.fromCodePoint(number) : ''
  })
}

function escape(value: string): string {
  return value.replace(/&/gu, '&amp;').replace(/</gu, '&lt;').replace(/>/gu, '&gt;')
    .replace(/\r\n?|\n/gu, '</w:t><w:br/><w:t xml:space="preserve">')
}

function archive(bytes: Uint8Array): Record<string, Uint8Array> {
  if (bytes.length > 8 * 1024 * 1024) throw new DocumentError(413, 'large')
  let total = 0, entries = 0
  const files = unzipSync(bytes, { filter: (entry) => {
    total += entry.originalSize; entries++
    if (total > LIMIT || entries > 2000 || /(?:^|\/)\.\.(?:\/|$)|^\//u.test(entry.name)) throw new DocumentError(413, 'large')
    return true
  } })
  if (!files['word/document.xml'] || !files['[Content_Types].xml']) throw new DocumentError(422, 'template')
  for (const [name, data] of Object.entries(files)) {
    if (/vbaProject|activeX|embeddings/iu.test(name)) throw new DocumentError(422, 'template')
    if (/\.(?:xml|rels)$/u.test(name)) {
      const text = strFromU8(data)
      if (/<!DOCTYPE|<!ENTITY|<w:(?:altChunk|fldSimple)|<w:instrText/iu.test(text)
        || (/\.rels$/u.test(name) && /TargetMode\s*=\s*["']External["']/iu.test(text))) throw new DocumentError(422, 'template')
    }
  }
  return files
}

function paragraphText(xml: string): string {
  return [...xml.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/gu)].map(match => decode(match[1] ?? '')).join('')
}

/** 从正文、页眉页脚提取跨文字片段的占位符，拒绝无标记模板。 */
export function inspectDocx(bytes: Uint8Array): { readonly slots: readonly TemplateSlot[]; readonly excerpt: string } {
  const files = archive(bytes), labels = new Set<string>(), paragraphs: string[] = []
  for (const [name, data] of Object.entries(files)) {
    if (!part.test(name)) continue
    const xml = strFromU8(data)
    for (const paragraph of xml.matchAll(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/gu)) {
      const text = paragraphText(paragraph[0])
      if (text) paragraphs.push(text)
      for (const match of text.matchAll(placeholder)) labels.add((match[1] ?? '').trim())
    }
  }
  if (!labels.size || labels.size > 100) throw new DocumentError(422, 'markers')
  return { slots: [...labels].map((label, index) => ({ key: `field_${index}`, label })), excerpt: paragraphs.join('\n').slice(0, 12_000) }
}

function fillParagraph(xml: string, values: ReadonlyMap<string, string>): string {
  const runs = [...xml.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/gu)]
  const texts = runs.map(run => decode(run[1] ?? ''))
  const combined = texts.join('')
  const offsets = texts.map((_, index) => texts.slice(0, index).join('').length)
  for (const match of [...combined.matchAll(placeholder)].reverse()) {
    const start = match.index, end = start + match[0].length
    const first = offsets.findIndex((offset, index) => offset <= start && offset + (texts[index]?.length ?? 0) > start)
    const last = offsets.findIndex((offset, index) => offset < end && offset + (texts[index]?.length ?? 0) >= end)
    if (first < 0 || last < 0) throw new DocumentError(422, 'template')
    const replacement = values.get((match[1] ?? '').trim())
    if (replacement === undefined) throw new DocumentError(422, 'missing')
    const prefix = (texts[first] ?? '').slice(0, start - (offsets[first] ?? 0))
    const suffix = (texts[last] ?? '').slice(end - (offsets[last] ?? 0))
    texts[first] = prefix + replacement + suffix
    if (first !== last) {
      texts[first] = prefix + replacement
      for (let index = first + 1; index < last; index++) texts[index] = ''
      texts[last] = suffix
    }
  }
  let index = 0
  return xml.replace(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/gu, () => `<w:t xml:space="preserve">${escape(texts[index++] ?? '')}</w:t>`)
}

/** 替换所有同名占位符，保留段落、表格与样式；未知或空字段拒绝输出。 */
export function renderDocx(bytes: Uint8Array, raw: unknown): Uint8Array {
  const { slots } = inspectDocx(bytes), content = slotValues(slots, raw, true)
  const values = new Map(slots.map(slot => [slot.label, content[slot.key] ?? '']))
  const files = archive(bytes)
  for (const [name, data] of Object.entries(files)) {
    if (!part.test(name)) continue
    const xml = strFromU8(data).replace(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/gu, paragraph => fillParagraph(paragraph, values))
    files[name] = strToU8(xml)
  }
  return zipSync(files)
}
