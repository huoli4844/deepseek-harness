// @vitest-environment jsdom
/** 核对物资工作方法中收发存主链路及独立来源分支的可见关系。 */
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { zh } from '../src/client/core/locales/locales.ts'
import { FlowChainView } from '../../yuanshu-doclib/src/client/procurement-chain/ProcurementChain.tsx'
import { MATERIALS_TEMPLATE } from '../../yuanshu-doclib/src/client/procurement-chain/procurement-chain-model.ts'

const t = (key: string, params?: Readonly<Record<string, unknown>>) => Object.entries(params ?? {}).reduce(
  (value, [name, replacement]) => value.replace(`{${name}}`, String(replacement)),
  zh[key as keyof typeof zh] ?? key)

afterEach(cleanup)

it('主链路按入库、上架、库存、出库和拣货排列', () => {
  expect(MATERIALS_TEMPLATE.rows[0]?.nodes.map(item => typeof item.title === 'string' ? t(item.title) : item.title.zh))
    .toEqual(['入库单', '入库单明细', '上架任务', '库存台账', '出库单', '出库单明细', '拣货任务'])
})

it('展示不同入库来源及保养备件、盘点调拨的关联关系', () => {
  render(<FlowChainView template={MATERIALS_TEMPLATE} t={t} />)
  expect(screen.getByText('不同入库来源独立办理，不表示所有来源依次执行。', { exact: false })).toBeTruthy()
  expect(screen.getByText('完工入库 → 生产完工独立过账 → 库存台账')).toBeTruthy()
  expect(screen.getByText('维修保养备件领退 → 实际过账与冲销 → 库存台账')).toBeTruthy()
  expect(screen.getByText('库存台账 → 办理库位调拨 → 库位调拨单')).toBeTruthy()
})
