/** 月度薪酬核算分析：复用财务与人力共用的共享模块，保留人力中心既有导入路径。 */
export { payrollDecision, salaryCents, verifiedSalary } from '../../shared/payroll-viewmodel.ts'
export type { PayrollRead, PayrollSnapshotLike } from '../../shared/payroll-viewmodel.ts'
