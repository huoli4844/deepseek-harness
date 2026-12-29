// @vitest-environment jsdom
/** 物资能力边界验证：差异明细纯投影仅保留存在字段，暂未开放面板使用业务语言且不伪造记录或写入口。 */
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { materialDiffView } from '../src/client/modules/material-center/material-boundary.ts'
import { MaterialArrivalReviewNotice, MaterialDiffNotice } from '../src/client/modules/material-center/MaterialBoundary.tsx'
import type { MaterialRead } from '../src/client/modules/material-center/model.ts'

afterEach(cleanup)

it('差异明细投影仅保留接口实际返回的盘点单级字段，缺失不补零', () => {
  const read: MaterialRead = { state: 'ready', rows: [
    { id: 1, code: 'PD-1', total_items: 18, matched_items: 16, diff_items: 2, diff_rate: '11%' },
    { id: 2, total_items: 0, matched_items: '', diff_items: null },
    { id: 3, code: 'PD-3', warehouse: '一仓' },
  ] }
  const view = materialDiffView(read)
  expect(view.state).toBe('ready')
  expect(view.rowCount).toBe(3)
  expect(view.summaries).toEqual([
    { id: '1', title: 'PD-1', fields: [
      { label: '盘点项数', value: '18' }, { label: '一致项数', value: '16' },
      { label: '差异项数', value: '2' }, { label: '差异率', value: '11%' },
    ] },
    { id: '2', title: '盘点单 #2', fields: [{ label: '盘点项数', value: '0' }] },
  ])
})

it('差异明细投影在来源未就绪时不提供摘要或零值', () => {
  for (const state of ['loading', 'denied', 'failure'] as const) {
    expect(materialDiffView({ state })).toEqual({ state, rowCount: 0, summaries: [] })
  }
  expect(materialDiffView(undefined)).toEqual({ state: 'loading', rowCount: 0, summaries: [] })
})

it('评审与结算以业务语言说明暂未开放，不放写按钮或假记录', () => {
  const { container } = render(<MaterialArrivalReviewNotice />)
  expect(screen.getByText('到货评审与结算付款暂未开放线上办理')).toBeTruthy()
  expect(screen.getByText('暂未开放')).toBeTruthy()
  expect(screen.getByText(/不展示评审或结算记录/)).toBeTruthy()
  expect(screen.getByText(/后续可查看的信息：到货单号/)).toBeTruthy()
  expect(screen.queryByText(/GenericJsonRequest|B 类|字段待确认/)).toBeNull()
  expect(container.querySelectorAll('button, input, select, textarea')).toHaveLength(0)
})

it('差异明细以业务语言说明逐项差异暂未开放，仅展示盘点差异汇总', () => {
  const view = materialDiffView({ state: 'ready', rows: [
    { id: 31, code: 'PD-1', total_items: 18, matched_items: 16, diff_items: 2, diff_rate: '11%' },
  ] })
  const { container } = render(<MaterialDiffNotice view={view} />)
  expect(screen.getByText('逐项物料差异暂未开放')).toBeTruthy()
  expect(screen.getByText('明细暂未开放')).toBeTruthy()
  expect(screen.getByText(/后续可查看的明细信息：盘点单标识/)).toBeTruthy()
  expect(screen.getByText('盘点差异汇总')).toBeTruthy()
  expect(screen.getByText('PD-1')).toBeTruthy()
  expect(screen.getByText('11%')).toBeTruthy()
  expect(screen.getByText(/差异调整暂不支持在此办理/)).toBeTruthy()
  expect(screen.queryByText(/C 类|缺少盘点明细只读接口|计划字段/)).toBeNull()
  expect(container.querySelectorAll('button, input, select, textarea')).toHaveLength(0)
})

it('差异明细来源受限或盘点单无差异字段时保持状态提示，不展示零值', () => {
  const denied = render(<MaterialDiffNotice view={materialDiffView({ state: 'denied' })} />)
  expect(screen.getByRole('alert').textContent).toContain('当前账号没有盘点单的读取权限')
  denied.unmount()
  render(<MaterialDiffNotice view={materialDiffView({ state: 'ready', rows: [{ id: 1, code: 'PD-1' }] })} />)
  expect(screen.getByText('当前盘点单未返回盘点项数、一致项数、差异项数与差异率字段。')).toBeTruthy()
})
