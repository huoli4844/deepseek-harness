/** 岗位业务流程视图：按岗位映射复用业务流程图谱并展示岗位说明，仅只读加载。 */
import { BusinessFlowScreen } from './BusinessFlowScreen.tsx'
import { ROLE_BUSINESS_FLOWS, type RoleBusinessFlowRole } from './role-flows.ts'
import css from './role-business-flow.module.css'

/** 岗位业务流程视图属性。 */
export interface RoleBusinessFlowProps {
  /** 岗位角色标识，用于选择对应流程图谱与说明。 */
  readonly role: RoleBusinessFlowRole
}

/**
 * 渲染岗位工作台内的业务流程图谱。
 * @param props - 岗位角色标识。
 * @returns 业务流程区域。
 */
export function RoleBusinessFlow({ role }: RoleBusinessFlowProps) {
  const config = ROLE_BUSINESS_FLOWS[role]
  return <section className={css.root} aria-label="业务流程">
    <p className={css.description}>{config.description}</p>
    <BusinessFlowScreen {...(config.flowKey === undefined ? {} : { flowKey: config.flowKey })} />
  </section>
}
