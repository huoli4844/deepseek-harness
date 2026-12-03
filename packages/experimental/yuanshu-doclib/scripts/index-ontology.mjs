/** 从指定 OWL 文件生成随桌面端分发的默认索引，导入其他文件时复用同一个解析器。 */
import { readFileSync, writeFileSync } from 'node:fs'
import { gzipSync } from "node:zlib"
import { JSDOM } from 'jsdom'
import { parseOntology } from '../src/client/ontology/source.ts'
globalThis.DOMParser = new JSDOM().window.DOMParser
const model = parseOntology(readFileSync(process.argv[2], 'utf8'))
writeFileSync(new URL('../src/client/ontology/default-model.json', import.meta.url), JSON.stringify(model) + '\n')
// 编辑器按需解压同一来源的完整 RDF/XML，使默认预览也能直接读取可编辑字段。
writeFileSync(new URL('../src/client/ontology/editor/default-source.json', import.meta.url),
  JSON.stringify(gzipSync(readFileSync(process.argv[2])).toString('base64')) + '\n')
