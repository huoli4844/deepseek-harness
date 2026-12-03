// @vitest-environment jsdom
/** 单过程、单关联往返与写入失败回归。 */
import { expect, it } from 'vitest'
import { applyEdit, bindings, signatures } from '../src/client/ontology/editor/operations.ts'
import { saveEdit } from '../src/client/ontology/editor/file-session.ts'
import { find, xmlDocument } from '../src/client/ontology/editor/xml.ts'
import { parseOntology } from '../src/client/ontology/source.ts'

const iri = 'urn:test:S1'
const sample = '<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#" xmlns:p="http://www.daml.org/services/owl-s/1.1/Process.owl#"><p:Process rdf:about="urn:test:S1"/></rdf:RDF>'
const signature = { key: '', direction: 'hasOutput' as const, label: '审批结论', type: 'urn:test:Decision', description: '本版本' }
const binding = { id: 'entry', source: 'knowledge' as const, reference: 'doc-1', purpose: '制度依据', version: '1', target: '' }

it('保存输出及单条关联，重开后可编辑解除，原输出仍可读取', () => {
  const doc = xmlDocument(sample)
  const node = find(doc, iri)
  if (!node) throw new Error('缺少过程')
  applyEdit(node, { kind: 'parameter', value: signature })
  const key = signatures(node)[0]?.key ?? ''
  applyEdit(node, { kind: 'binding', value: { ...binding, target: key } })
  const xml = new XMLSerializer().serializeToString(doc)
  const reopened = find(xmlDocument(xml), iri)
  if (!reopened) throw new Error('无法重开')
  expect(parseOntology(xml).flows[0]?.outputs?.[0]?.label).toBe('审批结论')
  expect(bindings(reopened)[0]?.target).toBe(key)
  expect(() =>{  applyEdit(reopened, { kind: 'parameter', value: { ...signature, key }, remove: true }) }).toThrow('linked')
  applyEdit(reopened, { kind: 'binding', value: { ...binding, reference: 'doc-2' } })
  expect(bindings(reopened)[0]?.reference).toBe('doc-2')
  applyEdit(reopened, { kind: 'binding', value: binding, remove: true })
  expect(bindings(reopened)).toHaveLength(0)
  expect(signatures(reopened)[0]?.type).toBe(signature.type)
})

it('发现外部修改后终止暂存写入', async () => {
  let aborted = false
  const handle = { name: 'S1.owl', getFile: async () => ({ text: async () => sample + ' ' }) as File,
    createWritable: async () => ({ abort: async () => { aborted = true } }) as FileSystemWritableFileStream }
  await expect(saveEdit({ xml: sample, doc: xmlDocument(sample), name: handle.name, handle }, iri,
    { kind: 'node', label: '过程', description: '' })).rejects.toThrow('conflict')
  expect(aborted).toBe(true)
})

it('按一个节点的关键词匹配并区分有效与无效的只读操作引用', async () => {
  const { matchOperations, checkReference } = await import('../src/client/ontology/editor/match-source.ts')
  const op = matchOperations('受控文档').find(row => row.id === 'getApiV1AppsShaoshiControlledDocuments')
  expect(op).toBeDefined()
  const signal = new AbortController().signal
  expect(await checkReference({ ...binding, source: 'api', reference: op?.id ?? '' }, signal)).toBe('apiFound')
  expect(await checkReference({ ...binding, source: 'api', reference: 'missing' }, signal)).toBe('apiMissing')
})

it('输出成果绑定正式表单字段，重开仍指向本参数', async () => {
  const { parameterTargets, adjacentSteps } = await import('../src/client/ontology/editor/parameter-links.ts')
  const { checkReference } = await import('../src/client/ontology/editor/match-source.ts')
  const doc = xmlDocument(sample)
  const node = find(doc, iri)!
  applyEdit(node, { kind: 'parameter', value: signature })
  const target = parameterTargets(node, String)[0]!
  const form = { ...binding, target: target.key, direction: target.direction, source: 'form' as const,
    reference: 'postApiV1AppsShaoshiControlledDocuments', resultField: 'code' }
  applyEdit(node, { kind: 'binding', value: form })
  expect(bindings(find(xmlDocument(new XMLSerializer().serializeToString(doc)), iri)!)[0]).toMatchObject({ ...form, direction: 'output' })
  expect(await checkReference(form, new AbortController().signal)).toBe('formFound')
  expect(() => { applyEdit(node, { kind: 'binding', value: { ...form, resultField: 'unknown' } }) }).toThrow('invalid')
  const parts = [1, 2, 3].map(target => ({ kind: 'Perform', label: '', parts: [], target }))
  expect(adjacentSteps({ kind: 'Sequence', label: '', parts }, 2)).toEqual({ before: 1, after: 3 })
  expect(adjacentSteps({ kind: 'Split', label: '', parts }, 2)?.after).toBeUndefined()
})
