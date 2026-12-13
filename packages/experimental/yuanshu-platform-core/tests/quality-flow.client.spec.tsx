// @vitest-environment jsdom
/** 质量工作方法展示截图中的业务分组和关键单据关系，不依赖后台请求。 */
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { zh } from '../src/client/core/locales/locales.ts'
import { FlowChainView } from '../../yuanshu-doclib/src/client/procurement-chain/ProcurementChain.tsx'
import { QUALITY_TEMPLATE } from '../../yuanshu-doclib/src/client/procurement-chain/procurement-chain-model.ts'

const t = (key: string, params?: Readonly<Record<string, unknown>>) => Object.entries(params ?? {}).reduce(
  (value, [name, replacement]) => value.replace(`{${name}}`, String(replacement)),
  zh[key as keyof typeof zh] ?? key)

afterEach(cleanup)

it('主链路以报检、检验任务和子任务为明确顺序', () => {
  expect(QUALITY_TEMPLATE.rows[0]?.nodes.map(item => typeof item.title === 'string' ? t(item.title) : item.title.zh))
    .toEqual(['质量报检', '检验任务', '检验子任务'])
})

it('展示批次证明、量具门禁、异常处置、逐轮验证和分支依据', () => {
  render(<FlowChainView template={QUALITY_TEMPLATE} t={t} />)
  for (const name of ['批次质量证明与特殊过程', '量具维修、复校与检验门禁', '物料耗损与批次追溯',
    '检验规范与检验记录', '检验基础配置', '特殊过程与批次放行', '异常与处置',
    '质量基础', '检验规范升版与实测依据', 'CAPA 逐轮验证与复发检查', '条件分支']) {
    expect(screen.getByText(name)).toBeTruthy()
  }
  expect(screen.getByText('计量器具维修 → 维修验收后复校 → 工装量具校准')).toBeTruthy()
  expect(screen.getByText('CAPA 逐轮验证记录 → 验证失败继续整改再验证 → CAPA 措施')).toBeTruthy()
  expect(screen.getByText('质量检验 → 登记报废结果 → 报废记录')).toBeTruthy()
})
