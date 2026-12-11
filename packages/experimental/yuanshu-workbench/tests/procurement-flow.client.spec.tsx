// @vitest-environment jsdom
/** 核对采购工作方法的主链路、扩展单据与关联关系在页面中可见。 */
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { zh } from '../src/client/core/locales/locales.ts'
import { FlowChainView } from '../../yuanshu-doclib/src/client/procurement-chain/ProcurementChain.tsx'
import { PROCUREMENT_TEMPLATE } from '../../yuanshu-doclib/src/client/procurement-chain/procurement-chain-model.ts'

const t = (key: string, params?: Readonly<Record<string, unknown>>) => Object.entries(params ?? {}).reduce(
  (value, [name, replacement]) => value.replace(`{${name}}`, String(replacement)),
  zh[key as keyof typeof zh] ?? key)

afterEach(cleanup)

it('主链路从请购到库存，并明确到货检验与入库的先后顺序', () => {
  expect(PROCUREMENT_TEMPLATE.rows[0]?.nodes.map(node => typeof node.title === 'string' ? t(node.title) : node.title.zh))
    .toEqual(['请购管理', '采购订单', '到货登记', '来料质量检验', '入库单', '库存台账'])
})

it('工作方法展示合同、检验依据、实付和供应商条件分支', () => {
  render(<FlowChainView template={PROCUREMENT_TEMPLATE} t={t} />)
  for (const name of ['供应承诺与到货', '来料检验与入库明细', '采购合同、付款与开票',
    '检验规范升版与实测依据', '供货资格、历史凭据与选商', '合同分期、分批与实际履约',
    '银行实付、逐笔分配与冲销', '条件分支']) {
    expect(screen.getByText(name)).toBeTruthy()
  }
  expect(screen.getByText('银行实付流水 → 错付时反向冲销 → 银行错付反向冲销')).toBeTruthy()
  expect(screen.getByText('供应商准入 → 下单前核对准入状态 → 采购订单')).toBeTruthy()
  expect(screen.getByRole('heading', { name: '供应商量具' })).toBeTruthy()
})
