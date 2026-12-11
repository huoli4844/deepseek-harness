// @vitest-environment jsdom
/** 核对研发工作方法的单据关系及版本留痕；不调用后台服务。 */
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { zh } from '../src/client/core/locales/locales.ts'
import { FlowChainView } from '../../yuanshu-doclib/src/client/procurement-chain/ProcurementChain.tsx'
import { DEV_TEMPLATE } from '../../yuanshu-doclib/src/client/procurement-chain/procurement-chain-model.ts'

const t = (key: string, params?: Readonly<Record<string, unknown>>) => Object.entries(params ?? {}).reduce(
  (value, [name, replacement]) => value.replace(`{${name}}`, String(replacement)),
  zh[key as keyof typeof zh] ?? key)

afterEach(cleanup)

it('研发链路保留主流程及八组单据', () => {
  expect(DEV_TEMPLATE.rows[0]?.nodes.map(item => typeof item.title === 'string' ? t(item.title) : item.title.zh))
    .toEqual(['研发需求', '技术需求与指标', '设计评审', '产品 BOM', '工艺路线', '测试验证'])
  expect(DEV_TEMPLATE.rows).toHaveLength(9)
  expect(DEV_TEMPLATE.rows.reduce((count, row) => count + row.nodes.length, 0)).toBe(38)
})

it('研发链路关联设计输入、试验运行及修订版本', () => {
  render(<FlowChainView template={DEV_TEMPLATE} t={t} />)
  for (const relation of [
    '设计输入 → 关联输入要求 → 设计输出',
    '试验样件 → 选用同计划样件 → 试验运行',
    '工程变更 → 按变更控制生效 → BOM 生效性',
    '标准工序修订版本 → 冻结当时图纸版本 → 工序修订图纸快照',
    '工艺路线 → 下达时冻结工序依据 → 工单工序',
  ]) expect(screen.getByText(relation)).toBeTruthy()
  expect(document.querySelector('[data-dense="true"]')).toBeTruthy()
})
