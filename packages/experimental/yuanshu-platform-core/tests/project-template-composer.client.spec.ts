// @vitest-environment jsdom
/** 模板草稿事务验证：保留已有内容、不自动发送、输入冻结和失败回滚。 */
import { expect, it, vi } from 'vitest'
import { prepareProjectTemplateDraft } from '../src/client/app/project-template-composer.ts'

it('追加提示语并加入原始文件，只聚焦输入框，不调用发送', () => {
  const file = new File(['original'], '项目计划.docx')
  let draft = '我已有的草稿'
  const rollback = vi.fn()
  const addFile = vi.fn(() => rollback)
  const focus = vi.fn()
  prepareProjectTemplateDraft({ canEdit: () => true, addFile,
    appendPrompt: (prompt) => { draft += `\n\n${prompt}`; return true }, focus }, file, '根据模板生成项目文件')
  expect(addFile).toHaveBeenCalledWith(file)
  expect(draft).toBe('我已有的草稿\n\n根据模板生成项目文件')
  expect(rollback).not.toHaveBeenCalled()
  expect(focus).toHaveBeenCalledTimes(1)
})

it('发送中不添加附件，也不修改输入内容', () => {
  const addFile = vi.fn(() => vi.fn())
  const appendPrompt = vi.fn(() => true)
  expect(() => {
    prepareProjectTemplateDraft({ canEdit: () => false, addFile, appendPrompt, focus: vi.fn() }, new File([''], '模板.docx'), '提示语')
  }).toThrow('当前输入框正在发送')
  expect(addFile).not.toHaveBeenCalled()
  expect(appendPrompt).not.toHaveBeenCalled()
})

it('追加提示语被拒绝时，只回滚本次附件，允许员工再次操作', () => {
  const rollback = vi.fn()
  const focus = vi.fn()
  expect(() => {
    prepareProjectTemplateDraft({ canEdit: () => true, addFile: () => rollback, appendPrompt: () => false, focus },
      new File([''], '模板.docx'), '提示语')
  }).toThrow('暂不可编辑')
  expect(rollback).toHaveBeenCalledTimes(1)
  expect(focus).not.toHaveBeenCalled()
})
