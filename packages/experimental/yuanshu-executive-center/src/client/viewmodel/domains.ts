/**
 * 经营工作台的业务域目录：用于经营总览与专题下钻，统一维护六个业务工作台的跳转标识。
 *
 * 只包含静态展示描述与面板标识，不读取数据、不复制其他工作台实现。
 */
import type { ExecutivePanelId } from '../model.ts'

/** 业务域目录项。 */
export interface DomainCatalogEntry {
  readonly id: string
  readonly title: string
  readonly workbenchLabel: string
  readonly panelId: ExecutivePanelId
  readonly description: string
  readonly note: string
}

/** 六个业务工作台目录，顺序与岗位设计基线一致。 */
export const DOMAIN_CATALOG: readonly DomainCatalogEntry[] = [
  {
    id: 'procurement',
    title: '采购',
    workbenchLabel: '采购工作台',
    panelId: 'yuanshu-procurement-center',
    description: '供应商档案、待准入供应商与采购协同。',
    note: '指标来自经营分析汇总的供应商模块；采购明细与操作请前往采购工作台。',
  },
  {
    id: 'material',
    title: '物资',
    workbenchLabel: '物资工作台',
    panelId: 'yuanshu-material-center',
    description: '物料档案与库存记录覆盖。',
    note: '指标来自经营分析汇总的物料与库存模块。',
  },
  {
    id: 'quality',
    title: '质量',
    workbenchLabel: '质量工作台',
    panelId: 'yuanshu-quality-center',
    description: '检验、不合格与质量异常的岗位工作台。',
    note: '指标来自经营分析汇总的检验记录、不合格品单与质量异常记录数；质量明细与处置请前往质量工作台。',
  },
  {
    id: 'finance',
    title: '财务',
    workbenchLabel: '财务工作台',
    panelId: 'yuanshu-finance-center',
    description: '项目合同、预算、成本与毛利组合。',
    note: '指标来自财务项目组合汇总（按当前权限可访问项目）；公司级经营指标待接入。',
  },
  {
    id: 'human',
    title: '人力',
    workbenchLabel: '人力工作台',
    panelId: 'yuanshu-human-center',
    description: '人力生命周期与员工事项。',
    note: '系统用户记录来自经营分析汇总，在职人数、本月离职与合同到期来自员工生命周期概览；招聘周期、人力成本与离职率等正式汇总待接入。',
  },
  {
    id: 'project',
    title: '项目管理',
    workbenchLabel: '项目管理',
    panelId: 'yuanshu-project-management',
    description: '项目组合、风险与里程碑进度。',
    note: '指标来自项目运营汇总（宿主按项目列表前 20 条聚合）。',
  },
]
