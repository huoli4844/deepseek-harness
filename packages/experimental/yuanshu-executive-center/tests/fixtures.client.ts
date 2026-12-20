/** 经营工作台测试快照：仅用于单测与渲染测试，不代表真实业务数据。 */
import type { ExecutiveSnapshot, LoadResult } from '../src/client/model.ts'

/** 北京时间 2026-12-19 10:30:00 的 epoch 毫秒。 */
export const FIXED_LOADED_AT = Date.UTC(2026, 11, 19, 2, 30, 0)

/**
 * 构造各来源均可读的测试快照。
 * @returns 完整测试快照。
 */
export function readySnapshot(): ExecutiveSnapshot {
  return {
    profile: {
      state: 'ready',
      data: {
        workbenchName: '经营工作台',
        tenantName: '少仕',
        roles: [{
          name: '总经理',
          code: 'executive',
          scopeType: 'company',
          department: '公司管理层',
          projectCount: 2,
          projectCodes: ['EP220501', 'EP220302'],
        }],
        capabilities: ['workbench', 'projects', 'finance'],
      },
    },
    briefing: {
      state: 'ready',
      data: {
        name: '经营工作台',
        rows: [
          { title: '今日待办', detail: '3' },
          { title: '高风险事项', detail: '1' },
        ],
      },
    },
    decisions: {
      state: 'ready',
      data: {
        name: '经营工作台',
        rows: [
          { title: 'PO-2026-018 交付延期可能影响样件验证', detail: '业务域：采购 · 推荐：启用备选供应商' },
          { title: 'PRJ-2026-007 项目预算超支', detail: '业务域：财务 · 推荐：提交预算调整说明' },
        ],
      },
    },
    assistant: {
      state: 'ready',
      data: {
        name: '经营工作台',
        items: [
          { kind: 'risk', id: 1, title: '采购交付延期', code: 'R-001', project: 'PRJ-2026-007', owner: '采购部', deadline: '2026-12-22', status: 'open' },
          { kind: 'task', id: 2, title: '确认备选供应商计划', project: 'PRJ-2026-007', owner: '项目经理' },
        ],
      },
    },
    projectOperations: {
      state: 'ready',
      data: {
        name: '',
        projects: [],
        metrics: {
          total: 6,
          active: 5,
          completed: 1,
          riskHigh: 1,
          riskMedium: 2,
          overdueMilestones: 1,
          overdueProjects: 1,
          avgProgress: 68,
          milestoneDone: 4,
          milestoneTotal: 10,
          budgetTotal: 500000,
          actualTotal: 560000,
          contractTotal: 620000,
          laborHours: 320,
          laborCost: 68000,
          nextNode: { name: '样件验证', planDate: '2026-12-25', project: 'PRJ-2026-007' },
        },
      },
    },
    finance: {
      state: 'ready',
      data: {
        projectCount: 6,
        activeProjects: 5,
        completedProjects: 1,
        contractAmount: 620000,
        budgetTotal: 500000,
        actualCost: 560000,
        grossMargin: 60000,
        grossMarginRate: 9.68,
        paidTotal: 300000,
        committedTotal: 200000,
        forecastTotal: 580000,
        invoicedTotal: 400000,
        laborHours: 320,
      },
    },
    overview: {
      state: 'ready',
      data: {
        salesMonths: [{ month: '2026-07', amount: 0 }, { month: '2026-10', amount: 203400 }],
        supplierRecords: 12,
        pendingSuppliers: 2,
        materialRecords: 96,
        inventoryRecords: 40,
        customerRecords: 8,
        missingContacts: 1,
        workCenters: 3,
        taskRecords: 20,
        riskRecords: 4,
        userRecords: 30,
        inspectionRecords: 23,
        ncmOrders: 4,
        qualityExceptions: 2,
        employeeHeadcount: 42,
        monthlyDepartures: 2,
        contractDue60: 3,
      },
    },
    approvals: {
      state: 'ready',
      data: {
        items: [
          { kind: 'approval', id: 101, title: '采购付款审批', nodeLabel: '财务复核', executionId: 'EX-101', status: 'pending', createdAt: '2026-12-19T02:00:00Z', expiresAt: '2026-12-20T02:00:00Z', approver: '财务负责人' },
          { kind: 'human', id: 102, title: '确认样件验收结论', nodeLabel: '项目经理确认', executionId: 'EX-102' },
        ],
      },
    },
    loadedAt: FIXED_LOADED_AT,
  }
}

/**
 * 构造所有来源均权限受限的测试快照。
 * @returns 全受限测试快照。
 */
export function deniedSnapshot(): ExecutiveSnapshot {
  const denied = <T>(): LoadResult<T> => ({ state: 'denied' })
  return {
    profile: denied(),
    briefing: denied(),
    decisions: denied(),
    assistant: denied(),
    projectOperations: denied(),
    finance: denied(),
    overview: denied(),
    approvals: denied(),
    loadedAt: FIXED_LOADED_AT,
  }
}

/**
 * 构造来源就绪但无任何记录的空快照，用于验证占位符与不填零。
 * @returns 空数据测试快照。
 */
export function emptySnapshot(): ExecutiveSnapshot {
  return {
    profile: { state: 'ready', data: { roles: [] } },
    briefing: { state: 'ready', data: { name: '', rows: [] } },
    decisions: { state: 'ready', data: { name: '', rows: [] } },
    assistant: { state: 'ready', data: { name: '', items: [] } },
    projectOperations: { state: 'ready', data: { name: '', projects: [] } },
    finance: { state: 'ready', data: { projectCount: 0 } },
    overview: { state: 'ready', data: {} },
    approvals: { state: 'ready', data: { items: [] } },
    loadedAt: FIXED_LOADED_AT,
  }
}
