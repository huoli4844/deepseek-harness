/** 插件内置本体流程验证：提示包含全部流程节点与关系，目录缺失时为空。 */
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { builtinOntologyPrompt, ontologyDirectory } from '../src/ontology-content.ts'

it('内置本体提示包含流程定义、节点关系与回答引用要求', async () => {
  const prompt = builtinOntologyPrompt()
  expect(prompt).toContain('已开启本体检索')
  expect(prompt).toContain('插件内置')
  expect(prompt).toContain('共 16 个流程')
  expect(prompt).toContain('「本体依据」')
  expect(prompt).toContain('### 客户销售与订单履约 - 主流程')
  expect(prompt).toContain('客户订单')
  expect(prompt).toContain('数据表：sc_customer_orders')
  expect(prompt).toContain('关系：')
  expect(prompt).toContain('### 项目中心 - 主流程')
  expect(prompt).toContain('评审通过后制定计划')
  expect(ontologyDirectory()).not.toContain('/src/ontology')
})

it('本体目录缺失或没有有效流程时返回空串', async () => {
  const root = await mkdtemp(join(tmpdir(), 'hangyu-ontology-'))
  try {
    expect(builtinOntologyPrompt(join(root, '缺失目录'))).toBe('')
    expect(builtinOntologyPrompt(root)).toBe('')
    await writeFile(join(root, 'broken.json'), '{broken')
    await writeFile(join(root, 'empty.json'), JSON.stringify({ title: '空流程', nodes: [] }))
    expect(builtinOntologyPrompt(root)).toBe('')
  } finally { await rm(root, { recursive: true, force: true }) }
})
