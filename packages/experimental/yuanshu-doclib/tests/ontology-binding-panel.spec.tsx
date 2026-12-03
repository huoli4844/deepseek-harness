// @vitest-environment jsdom
/** 从节点面板选择条款、保存到 XML，再单独试查业务记录。 */
import { webcrypto } from 'node:crypto'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { EditorPanel } from '../src/client/ontology/editor/EditorPanel.tsx'
import { versionsOperation } from '../src/client/ontology/editor/evidence-source.ts'
import { bindings, applyEdit } from '../src/client/ontology/editor/operations.ts'
import { xmlDocument } from '../src/client/ontology/editor/xml.ts'
import { t } from './support.client.ts'

afterEach(() => { cleanup(); vi.unstubAllGlobals(); localStorage.clear() })

it('两条关联分别保存、核验并保留各自结果', async () => {
  vi.stubGlobal('crypto', webcrypto)
  localStorage.setItem('workbench-client-token', 'test')
  vi.stubGlobal('fetch', vi.fn((url: string) => {
    const data = url.includes('/controlled-documents?') ? { items: [{ id: '7', code: 'S1', name: '规程' }], total: 1 }
      : url.endsWith('/reading') ? { paragraphs: ['原文一'] }
        : url.endsWith('/versions') ? { items: [], total: 0 }
          : url.endsWith('/documents/1') ? { document: { id: 1, updated_at: 'd1' } } : { list: [] }
    return Response.json({ code: 200, data })
  }))
  const doc = xmlDocument('<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="urn:test:S1"/></rdf:RDF>')
  const node = doc.documentElement.firstElementChild!
  const base = { target: '', version: '', purpose: '制度', reference: '1', id: 'one', source: 'knowledge' as const }
  applyEdit(node, { kind: 'binding', value: base })
  applyEdit(node, { kind: 'binding', value: { ...base, id: 'two', purpose: '版本', reference: versionsOperation, source: 'api' } })
  render(<EditorPanel node={node} modelNode={{ label: 'S1', kind: 'Process', children: [], relations: [] }} classes={[]}
    t={t} tab="binding" close={vi.fn()} save={async (edit) => { applyEdit(node, edit) }} />)
  const section = (name: string) => within(screen.getByText(name, { selector: 'strong' }).closest('section')!)
  fireEvent.click(section('制度').getByText(t('owlEdit.edit')))
  fireEvent.click(screen.getByText(t('owlEdit.loadClause')))
  const option = await screen.findByRole('option', { name: '原文一' })
  fireEvent.change(option.parentElement!, { target: { value: option.getAttribute('value') } })
  fireEvent.click(screen.getByText(t('owlEdit.save')))
  await screen.findByText('制度', { selector: 'strong' })
  const reopened = xmlDocument(new XMLSerializer().serializeToString(doc))
  expect(bindings(reopened.documentElement.firstElementChild!)[0]?.clause?.hash).toHaveLength(64)
  expect(new XMLSerializer().serializeToString(doc)).not.toContain('原文一')
  fireEvent.click(section('制度').getByText(t('owlEdit.test')))
  await screen.findByText(t('owlEdit.clauseOk'))
  fireEvent.change(section('版本').getByRole('searchbox'), { target: { value: 'S1' } })
  fireEvent.click(section('版本').getByRole('button', { name: t('doclib.search') }))
  await screen.findByRole('option', { name: /S1 · 规程/u })
  expect(section('版本').getByRole('textbox')).toHaveProperty('value', '')
  fireEvent.change(section('版本').getByRole('combobox'), { target: { value: '7' } })
  expect(section('版本').getByRole('textbox')).toHaveProperty('value', '7')
  fireEvent.click(section('版本').getByText(t('owlEdit.test')))
  await screen.findByText(/total = 0/u)
  expect(section('制度').getByText(t('owlEdit.clauseOk'))).toBeDefined()
})

it('先选择输出参数，再选择业务表单与交付字段', async () => {
  const doc = xmlDocument('<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="urn:test:S1"/></rdf:RDF>')
  const node = doc.documentElement.firstElementChild!
  applyEdit(node, { kind: 'parameter', value: { key: '', direction: 'hasOutput', label: '文件编号', type: 'urn:test:Code', description: '' } })
  render(<EditorPanel node={node} modelNode={{ label: '文件登记', kind: 'Process', children: [], relations: [] }} classes={[]}
    t={t} tab="binding" close={vi.fn()} save={async (edit) => { applyEdit(node, edit) }} />)
  fireEvent.click(screen.getByRole('button', { name: '文件编号' }))
  fireEvent.click(screen.getByRole('button', { name: t('owlEdit.form') }))
  fireEvent.change(screen.getByRole('combobox', { name: t('owlEdit.form'), exact: true }), { target: { value: 'postApiV1AppsShaoshiControlledDocuments' } })
  fireEvent.change(screen.getByRole('combobox', { name: t('owlEdit.formField'), exact: true }), { target: { value: 'code' } })
  fireEvent.click(screen.getByRole('button', { name: t('owlEdit.save') }))
  await screen.findByRole('button', { name: t('owlEdit.test') })
  expect(bindings(node)[0]).toMatchObject({ direction: 'output', source: 'form', resultField: 'code' })
})

it('输出参数行直接显示生成接口，并按方向打开指定参数', async () => {
  const { ParameterPanel } = await import('../src/client/ontology/ParameterPanel.tsx')
  const target = { key: 'urn:test:report', direction: 'output', role: 'owlEdit.yields', label: '报告' } as const
  const source = { id: 'one', source: 'api', intent: 'generate', reference: 'postApiV1AppsShaoshiControlledDocuments',
    purpose: '登记报告', version: '', target: target.key, direction: 'output' } as const
  const open = vi.fn()
  render(<ParameterPanel node={{ label: '登记', kind: 'Process', children: [], relations: [], outputs: [{ label: '报告', role: 'generated' }] }}
    targets={[target]} links={[source, { ...source, id: 'two', purpose: '其他输入引用', direction: 'input' }]} open={open} t={t} close={vi.fn()} />)
  expect(screen.getByText(/登记报告/u)).toBeDefined()
  expect(screen.queryByText(/其他输入引用/u)).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: /数据关联.*报告/u }))
  expect(open).toHaveBeenCalledWith(target)
  const { checkReference } = await import('../src/client/ontology/editor/match-source.ts')
  expect(await checkReference(source, new AbortController().signal)).toBe('generationFound')
})

it('打开关联即检索当前参数，人工核对并确认后才保存', async () => {
  localStorage.setItem('workbench-client-token', 'test')
  const fetcher = vi.fn(() => Response.json({ code: 200, data: { list: [{ id: 9, title: '检验规程文件' }], total: 1 } }))
  vi.stubGlobal('fetch', fetcher)
  const node = xmlDocument('<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="urn:test:S1"/></rdf:RDF>')
    .documentElement.firstElementChild!
  applyEdit(node, { kind: 'parameter', value: { key: '', direction: 'hasInput', label: '检验规程文件', type: 'urn:test:File', description: '' } })
  const save = vi.fn(async (edit: Parameters<typeof applyEdit>[1]) => { applyEdit(node, edit) })
  render(<EditorPanel node={node} modelNode={{ label: 'S1', kind: 'Process', children: [], relations: [] }} classes={[]}
    t={t} tab="binding" close={vi.fn()} save={save} />)
  await screen.findByRole('option', { name: /检验规程文件/u })
  expect(fetcher).toHaveBeenCalledTimes(1)
  fireEvent.click(screen.getByRole('button', { name: t('owlEdit.reviewProposed') }))
  expect(save).not.toHaveBeenCalled()
  expect(screen.getByLabelText(t('owlEdit.ref'))).toHaveProperty('value', '9')
  fireEvent.click(screen.getByRole('button', { name: t('owlEdit.save') }))
  expect(bindings(node)[0]).toMatchObject({ source: 'knowledge', direction: 'input', reference: '9' })
})
