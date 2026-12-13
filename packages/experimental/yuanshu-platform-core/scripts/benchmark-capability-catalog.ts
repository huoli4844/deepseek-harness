/** 离线能力目录基准：读取指定 Swagger，仅用内存 SQLite 测索引、检索与摘要体积，不写用户目录。 */
import { readFileSync } from 'node:fs'
import { performance } from 'node:perf_hooks'
import { CapabilityCatalogStore } from '../src/capability-catalog/store.ts'
import { restCapabilityEntries } from '../src/capability-catalog/projection.ts'
import { parseLiveReads } from '../src/api-catalog/live.ts'
import { apiEntriesToWire, searchApiCatalog, apiSearchTerms } from '../src/api-catalog/search.ts'
const path = process.argv[2]
if (!path) throw new Error('请提供 Swagger JSON 文件路径')
const doc: unknown = JSON.parse(readFileSync(path, 'utf8'))
const db = new CapabilityCatalogStore(':memory:')
try {
  const begin = performance.now()
  const entries = restCapabilityEntries(doc)
  db.replace('rest:benchmark', { document: doc, checkedAt: Date.now(), etag: null, modified: null }, entries)
  const writeMs = performance.now() - begin
  const catalog = parseLiveReads(doc)
  const timings: number[] = []
  let hits = searchApiCatalog(catalog, '项目')
  for (let i=0;i<30;i++) {
    const start=performance.now()
    const paths = new Set(db.entries('rest:benchmark',apiSearchTerms('项目').join(' '),'GET',true).map(row=>row.path))
    hits = searchApiCatalog(catalog.filter(row=>paths.has(row.path)),'项目')
    timings.push(performance.now()-start)
  }
  const before = JSON.stringify(apiEntriesToWire(hits))
  const after = JSON.stringify(hits.map(entry=>({ path:entry.path,summary:entry.summary,tag:entry.tag,
    operation_id:catalog.find(item=>item.path===entry.path)?.operationId,
    required_params:entry.params.filter(param=>param.required).map(param=>param.name) })))
  console.log(JSON.stringify({ operations:entries.length,reads:catalog.length,initialIndexMs:writeMs,
    localSearchMedianMs:timings.sort((a,b)=>a-b)[15],
    sample:'项目，默认八条候选',previousChars:before.length,summaryChars:after.length,reductionPercent:Math.round((1-after.length/before.length)*100) },null,2))
} finally {db.close()}
