// @vitest-environment jsdom
/** 核对财务工作方法的关键单据关联；不调用后台或验证真实财务数据。 */
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { zh } from '../src/client/core/locales/locales.ts'
import { FlowChainView } from '../../yuanshu-doclib/src/client/procurement-chain/ProcurementChain.tsx'
import { FINANCE_TEMPLATE } from '../../yuanshu-doclib/src/client/procurement-chain/procurement-chain-model.ts'

const t = (key: string, params?: Readonly<Record<string, unknown>>) => Object.entries(params ?? {}).reduce(
  (value, [name, replacement]) => value.replace(`{${name}}`, String(replacement)),
  zh[key as keyof typeof zh] ?? key)

afterEach(cleanup)

it('财务链路保留主流程及九组分支', () => {
  expect(FINANCE_TEMPLATE.rows[0]?.nodes.map(item => typeof item.title === 'string' ? t(item.title) : item.title.zh))
    .toEqual(['合同管理', '项目预算', '工时填报', '项目成本', '付款申请', '发票管理', '项目结算'])
  expect(FINANCE_TEMPLATE.rows).toHaveLength(10)
  expect(FINANCE_TEMPLATE.rows.reduce((count, row) => count + row.nodes.length, 0)).toBe(38)
})

it('财务链路区分实际履约、回款核销、实付分配与反向冲销', () => {
  render(<FlowChainView template={FINANCE_TEMPLATE} t={t} />)
  for (const relation of [
    '合同分批交付计划 → 对应实际交付及收货 → 合同实际履约凭据',
    '实际收款单 → 分配实际到账款项 → 收款核销明细',
    '银行实付流水 → 逐笔匹配发票及采购行 → 实付采购逐笔匹配',
    '银行实付流水 → 错付时反向冲销 → 银行错付反向冲销',
  ]) expect(screen.getByText(relation)).toBeTruthy()
  expect(document.querySelectorAll('[data-branch="true"]')).toHaveLength(1)
  expect(document.querySelector('[data-dense="true"]')).toBeTruthy()
})
