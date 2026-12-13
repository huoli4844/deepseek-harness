/** 从最终回答中提取适合朗读的短句，字幕与播放共用同一份文本。 */
export function sentences(markdown: string): string[] {
  const result: string[] = []
  let fence = ''
  const lines = markdown.replace(/<(pre|table|code)\b[^>]*>[\s\S]*?<\/\1>/giu, '').split(/\r?\n/u)
  for (const raw of lines) {
    const line = raw.trim()
    if (fence) {
      if (line.startsWith(fence)) fence = ''
      continue
    }
    const marker = /^(?:`{3,}|~{3,})/u.exec(line)?.[0]
    if (marker) { fence = marker; continue }
    if (line.includes('|') || /^(?: {4}|\t)/u.test(raw)) continue
    const text = line.replace(/`+[^`]*`+/gu, '').replace(/!\[[^\]]*\]\([^)]*\)/gu, '')
      .replace(/\[([^\]]+)\]\([^)]*\)/gu, '$1').replace(/https?:\/\/[^\s，。！？]+/gu, '')
      .replace(/^(?:#{1,6}|>|[-+*]|\d+[.)])\s+/u, '').replace(/[*_~`]/gu, '').trim()
    for (const sentence of text.split(/(?<=[。！？；!?])|(?<=\.)\s+/u)) {
      const rest = Array.from(sentence.trim())
      while (rest.length) {
        // 普通长句完整合成，超长句优先在分句处停顿，避免频繁重置语调。
        const pause = rest.length > 96 ? rest.slice(0, 96).findLastIndex(char => '，、：, '.includes(char)) : -1
        const part = rest.splice(0, pause >= 24 ? pause + 1 : 96).join('').trim()
        if (/[\p{L}\p{N}]/u.test(part)) result.push(part)
      }
    }
  }
  return result
}
