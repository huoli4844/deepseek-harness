/** 从指定 OWL 文件生成随桌面端分发的默认索引，导入其他文件时复用同一个解析器。 */
import { readFileSync, writeFileSync } from 'node:fs'
import { JSDOM } from 'jsdom'
import { parseOntology } from '../src/client/ontology/source.ts'
globalThis.DOMParser = new JSDOM().window.DOMParser
const model = parseOntology(readFileSync(process.argv[2], 'utf8'))
writeFileSync(new URL('../src/client/ontology/default-model.json', import.meta.url), JSON.stringify(model) + '\n')
