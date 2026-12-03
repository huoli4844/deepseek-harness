// @vitest-environment jsdom
/** 用随包真实流程核对树图联动、文件解析及回环处理。 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { ParameterPanel } from '../src/client/ontology/ParameterPanel.tsx'
import { OntologyWorkbench } from '../src/client/ontology/index.ts'
import { rootsOf } from '../src/client/ontology/viewmodel.ts'
import { parseOntology } from '../src/client/ontology/source.ts'
import { t } from './support.client.ts'

afterEach(cleanup)

it('默认打开检验过程，点击图可下钻，返回后可从左树切换', () => {
  render(<OntologyWorkbench t={t} />)
  const heading = () => document.querySelector('header strong')?.textContent
  expect(heading()).toBe('S4 检验过程')
  fireEvent.click(screen.getByRole('button', { name:/检验进货和处理紧急放行/u }))
  expect(heading()).toBe('S4 检验过程')
  fireEvent.click(screen.getByRole('button', { name: '打开子流程' }))
  expect(heading()).toBe('检验进货和处理紧急放行')
  fireEvent.click(screen.getByRole('button', { name:/返回上一级/u }))
  expect(heading()).toBe('S4 检验过程')
  fireEvent.click(screen.getByTitle('S3 采购过程'))
  expect(heading()).toBe('S3 采购过程')
})

it('按命名空间读取父类，互为父类也可找到树入口', () => {
  const model = parseOntology('<r:RDF xmlns:r="http://www.w3.org/1999/02/22-rdf-syntax-ns#" xmlns:s="http://www.w3.org/2000/01/rdf-schema#" xmlns:o="http://www.w3.org/2002/07/owl#"><o:Class r:about="#A"><s:subClassOf r:resource="#B"/></o:Class><o:Class r:about="#B"><s:subClassOf r:resource="#A"/></o:Class></r:RDF>')
  expect(rootsOf(model.classes)).toEqual([0])
  expect(model.classes[0]?.children).toEqual([1])
  expect(() => parseOntology('<html/>')).toThrow()
})

it('S1 的新编文件分支保留判断、两次有序调用与有向连线', () => {
  const page = render(<OntologyWorkbench t={t} />)
  fireEvent.click(page.getByTitle('S1 形成文件的信息过程'))
  expect(page.getByText('本次受理事项类型 = 新编文件')).toBeDefined()
  const steps = page.container.querySelectorAll('button[style][title]')
  expect(steps[0]?.textContent).toContain('编制、编号并审批新受控文件')
  expect(steps[1]?.textContent).toContain('归档并发放受控文件版本')
  expect(page.container.querySelectorAll('path[marker-end]').length).toBeGreaterThan(steps.length)
})

it('类图可按 IRI 查找过程，类图与流程图均响应画布滚轮', () => {
  const page = render(<OntologyWorkbench t={t} />)
  const wheelZoom = () => {
    const svg = page.container.querySelector('section svg[aria-hidden=true]')
    const drawing = svg?.parentElement?.parentElement
    if (!drawing) throw new Error('缺少画布')
    fireEvent.wheel(drawing, { deltaY: -100 })
    expect(Number(drawing.style.zoom)).toBeGreaterThan(1)
  }
  wheelZoom()
  fireEvent.click(screen.getByRole('button', { name: '类与关系' }))
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'iso19450#Process' } })
  fireEvent.click(screen.getByTitle('https://w3id.org/opm/iso19450#Process'))
  expect(page.container.querySelector('header strong')?.textContent).toBe('过程')
  expect(screen.getAllByText('继承自').length).toBeGreaterThan(0)
  wheelZoom()
})

it('无参数节点只显示一条提示，切换节点后显示已声明的参数', () => {
  const node = { label: '过程', kind: 'Process', children: [], relations: [], outputs: [] }
  const panel = render(<ParameterPanel node={node} close={() => {}} t={t} />)
  expect(screen.getByText(t('doclib.owl.noParameters'))).toBeDefined()
  expect(screen.queryByText(t('doclib.owl.inputs'))).toBeNull()
  expect(screen.queryByText(t('doclib.owl.outputs'))).toBeNull()
  panel.rerender(<ParameterPanel node={{ ...node, inputs: [{ label: '工程更改输入', role: 'tool' }] }} close={() => {}} t={t} />)
  expect(screen.queryByText(t('doclib.owl.noParameters'))).toBeNull()
  expect(screen.getByText('工程更改输入')).toBeDefined()
})

it('默认预览中可直接编辑及打开数据关联', async () => {
  render(<OntologyWorkbench t={t} />)
  fireEvent.click(screen.getByRole('button', { name:/检验进货和处理紧急放行/u }))
  expect(screen.getByRole('button', { name: '编辑节点' })).toBeDefined()
  fireEvent.click(screen.getByRole('button', { name: '数据关联' }))
  expect(await screen.findByText(t('owlEdit.input'))).toBeDefined()
  expect(screen.getByText(t('owlEdit.output'))).toBeDefined()
  fireEvent.click(screen.getByRole('button', { name: '编辑节点' }))
  expect(screen.getByRole('button', { name: '添加输出' })).toBeDefined()
})
