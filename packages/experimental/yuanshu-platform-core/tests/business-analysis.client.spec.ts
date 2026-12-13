import { describe, expect, it } from 'vitest'
import { portfolioValue } from '../src/client/modules/business-analysis/viewmodel.ts'

describe('经营分析项目组合口径', () => {
  it('财务来源不可用或单项缺失时留空，不把缺项计作零', () => {
    expect(portfolioValue(undefined, 'contracts')).toBe('—')
    expect(portfolioValue({ projectCount: 2, contractAmount: 100 }, 'cost')).toBe('—')
    expect(portfolioValue({ projectCount: 2 }, 'projects')).toBe('2')
  })

  it('项目毛利率只展示已核实的汇总结果', () => {
    expect(portfolioValue({ projectCount: 1, grossMarginRate: 25.5 }, 'marginRate')).toBe('25.50%')
    expect(portfolioValue({ projectCount: 1, grossMargin: 50 }, 'marginRate')).toBe('—')
  })
})
