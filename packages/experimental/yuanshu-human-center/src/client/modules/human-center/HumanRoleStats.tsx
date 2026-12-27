/** 人力分析人员角色统计：展示全公司账号的生效角色分布。 */
import type { HumanRoleStats as RoleStats } from './role-stats-source.ts'
import css from './human-role-stats.module.css'

/**
 * 渲染全公司人员角色分布面板。
 * @param props - 角色统计快照、加载与错误状态。
 * @returns 人员角色统计区域。
 */
export function HumanRoleStats({ stats, loading, error }: {
  readonly stats: RoleStats | undefined
  readonly loading: boolean
  readonly error: boolean
}) {
  const maxCount = Math.max(1, ...(stats?.roles.map(role => role.count) ?? [0]))
  return <section className={css.panel} aria-label="人员角色统计">
    <header className={css.header}>
      <div>
        <h2>人员角色统计</h2>
        <p>全公司账号生效角色分布 · 一人可拥有多个角色</p>
      </div>
      {stats !== undefined && !loading && !error && <span className={css.scope}>当前租户全部账号</span>}
    </header>
    {loading ? <p className={css.state} role="status">正在加载角色统计…</p>
      : error ? <p className={css.state} role="alert">人员角色统计读取失败，请检查成员读取权限后重试。</p>
        : stats === undefined || stats.roles.length === 0 ? <p className={css.state}>暂无可展示的角色分布数据</p>
          : <>
            <div className={css.summary} aria-label="角色统计概览">
              <div><span>成员总数</span><strong>{stats.totalMembers}</strong></div>
              <div><span>已分配角色</span><strong>{stats.assignedMembers}</strong></div>
              <div><span>角色种类</span><strong>{stats.roles.length}</strong></div>
              <div><span>在职成员</span><strong>{stats.activeMembers}</strong></div>
            </div>
            <ul className={css.roles} aria-label="角色分布列表">
              {stats.roles.map((role) => {
                const share = stats.totalMembers > 0 ? role.count / stats.totalMembers * 100 : 0
                return <li key={role.name} className={css.role}>
                  <div className={css.roleHead}>
                    <span className={css.roleName} title={role.name}>{role.name}</span>
                    <strong className={css.roleCount}>{role.count} 人</strong>
                    <em className={css.roleShare}>{share.toFixed(1)}%</em>
                  </div>
                  <div className={css.track} aria-hidden="true">
                    <span className={css.bar} style={{ width: `${String(role.count / maxCount * 100)}%` }} />
                  </div>
                </li>
              })}
            </ul>
            <p className={css.note}>占比＝持有该角色的人数 ÷ 成员总数；同一成员可同时拥有多个角色，各项占比合计可能超过 100%。</p>
          </>}
  </section>
}
