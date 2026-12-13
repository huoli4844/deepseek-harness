// @vitest-environment jsdom
/** 核对行政工作方法中采购主链路和分批验收、固定资产、会议关联。 */
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { zh } from '../src/client/core/locales/locales.ts'
import { FlowChainView } from '../../yuanshu-doclib/src/client/procurement-chain/ProcurementChain.tsx'
import { ADMIN_TEMPLATE } from '../../yuanshu-doclib/src/client/procurement-chain/procurement-chain-model.ts'

const t = (key: string, params?: Readonly<Record<string, unknown>>) => Object.entries(params ?? {}).reduce(
  (value, [name, replacement]) => value.replace(`{${name}}`, String(replacement)),
  zh[key as keyof typeof zh] ?? key)

afterEach(cleanup)

it('主链路从申请、计划和合并需求推进到报价与订单', () => {
  expect(ADMIN_TEMPLATE.rows[0]?.nodes.map(item => typeof item.title === 'string' ? t(item.title) : item.title.zh))
    .toEqual(['采购申请', '月度方案', '方案明细', '合并需求明细', '供应商报价', '行政采购订单'])
})

it('分批复验决定入库和付款额度，用品、资产与会议保留关联', () => {
  render(<FlowChainView template={ADMIN_TEMPLATE} t={t} />)
  expect(screen.getByText('逐批复验 → 通过数量恢复可入库额度 → 换货合格入库')).toBeTruthy()
  expect(screen.getByText('逐批复验 → 通过数量恢复可付款额 → 分次付款')).toBeTruthy()
  expect(screen.getByText('盘点明细 → 按差异阈值分档上报 → 盘点差异上报')).toBeTruthy()
  expect(screen.getByText('固定资产对账 → 生成逐项对账差异 → 对账差异明细')).toBeTruthy()
  expect(screen.getByText('会议记录 → 登记行动项 → 会议行动项')).toBeTruthy()
})
