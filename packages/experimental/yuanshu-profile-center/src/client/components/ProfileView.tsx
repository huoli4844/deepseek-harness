/**
 * 个人中心展示组件：基础资料、当前与兼任岗位、租户信息与权限概览。
 *
 * 纯展示组件，只消费视图模型；只读展示，不提供租户切换、退出登录或权限编辑。
 */
import {
  IconCheckCircleOutlineRegular,
  IconLayersOutlineRegular,
  IconUserOutlineRegular,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PositionItemModel, ProfileNoticeModel, ProfileViewModel } from '../profile-viewmodel.ts'
import { FieldCard, InfoField, fieldValueText, publicCenterCss as css, SectionCard, SectionNotice, tierLabel } from '@deepseek-ai/dsh-yuanshu-platform-core/client'

/** 个人中心展示组件属性。 */
export interface ProfileViewProps {
  readonly model: ProfileViewModel
}

/** 渲染单个来源降级说明列表。 */
function NoticeList({ notices }: { readonly notices: readonly ProfileNoticeModel[] }) {
  if (notices.length === 0) return null
  return (
    <>
      {notices.map(notice => (
        <SectionNotice key={`${notice.state}-${notice.what}`} state={notice.state} what={notice.what} />
      ))}
    </>
  )
}

/** 渲染基础资料区块。 */
function BasicSection({ model }: { readonly model: ProfileViewModel['basic'] }) {
  return (
    <SectionCard title="基础资料" className={css.profileBasic} note="来源：身份基础资料与工作台档案；未知字段显示占位并标注来源。">
      {model.state !== 'ready'
        ? <SectionNotice state={model.state} what="基础资料" />
        : (
          <div className={css.stackTight}>
            <NoticeList notices={model.notices} />
            <dl className={`${css.fieldGrid} ${css.profileBasicGrid}`}>
              {model.fields.map(field => <InfoField key={field.id} label={field.label} field={field.field} />)}
            </dl>
          </div>
        )}
    </SectionCard>
  )
}

/** 渲染单个岗位卡片。 */
function PositionCard({ item }: { readonly item: PositionItemModel }) {
  return (
    <article className={css.positionCard} aria-label={`${fieldValueText(item.name)}岗位任职`}>
      <header className={css.positionHeader}>
        <strong className={css.positionName}>{fieldValueText(item.name)}</strong>
        <span className={css.tag}>{item.primary ? '主岗' : '兼任'}</span>
      </header>
      <small className={css.source}>岗位名称：{tierLabel(item.name)} · 来源：{item.name.source}</small>
      <dl className={css.fieldGrid}>
        {item.rows.map(row => <InfoField key={row.id} label={row.label} field={row.field} />)}
      </dl>
    </article>
  )
}

/** 渲染当前岗位与兼任岗位区块。 */
function PositionsSection({ model }: { readonly model: ProfileViewModel['positions'] }) {
  return (
    <SectionCard title="当前岗位与兼任岗位" note={model.note}>
      {model.state !== 'ready'
        ? <SectionNotice state={model.state} what="岗位任职记录" />
        : (
          <div className={css.stackTight}>
            {model.definitionsState !== 'ready' && (
              <SectionNotice state={model.definitionsState} what="岗位目录" />
            )}
            {model.primary.length === 0 && model.concurrent.length === 0
              ? (
                <dl className={css.fieldList}>
                  <InfoField label="当前任职" field={model.placeholder} />
                </dl>
              )
              : (
                <>
                  <div className={css.positionGroup}>
                    <h3 className={css.groupTitle}>当前岗位</h3>
                    {model.primary.length === 0
                      ? (
                        <dl className={css.fieldList}>
                          <InfoField label="当前主岗" field={model.placeholder} />
                        </dl>
                      )
                      : (
                        <div className={css.positionList}>
                          {model.primary.map(item => <PositionCard key={item.id} item={item} />)}
                        </div>
                      )}
                  </div>
                  <div className={css.positionGroup}>
                    <h3 className={css.groupTitle}>兼任岗位</h3>
                    {model.concurrent.length === 0
                      ? <p className={css.hint}>当前没有生效的兼任岗位记录。</p>
                      : (
                        <div className={css.positionList}>
                          {model.concurrent.map(item => <PositionCard key={item.id} item={item} />)}
                        </div>
                      )}
                  </div>
                </>
              )}
          </div>
        )}
    </SectionCard>
  )
}

/** 渲染租户信息区块。 */
function TenantSection({ model }: { readonly model: ProfileViewModel['tenant'] }) {
  return (
    <SectionCard title="租户" note={model.note}>
      {model.state !== 'ready'
        ? <SectionNotice state={model.state} what="租户信息" />
        : (
          <div className={css.stackTight}>
            <NoticeList notices={model.notices} />
            <div className={css.metricGrid}>
              <FieldCard label="当前租户" field={model.tenantName} />
              <FieldCard label="租户标识" field={model.tenantId} />
            </div>
          </div>
        )}
    </SectionCard>
  )
}

/** 渲染权限概览区块。 */
function AccessSection({ model }: { readonly model: ProfileViewModel['access'] }) {
  return (
    <SectionCard title="权限概览" note={model.note}>
      {model.state !== 'ready'
        ? <SectionNotice state={model.state} what="权限数据" />
        : (
          <div className={css.stackTight}>
            <div className={css.metricGrid}>
              <FieldCard label="权限接口角色" field={model.roles} />
              <FieldCard label="权限编码数量" field={model.permissionCount} />
            </div>
          </div>
        )}
    </SectionCard>
  )
}

/**
 * 渲染个人中心页面。
 * @param props - 个人中心视图模型。
 * @returns 个人中心页面元素。
 */
export function ProfileView({ model }: ProfileViewProps) {
  const primaryCount = model.positions.state === 'ready' ? `${model.positions.primary.length} 个` : '— — —'
  const concurrentCount = model.positions.state === 'ready' ? `${model.positions.concurrent.length} 个` : '— — —'
  const permissionCount = model.access.state === 'ready' && model.access.permissions !== undefined
    ? `${model.access.permissions.length} 项`
    : '— — —'
  return (
    <div className={css.profileDashboard}>
      <section className={css.profileHero} aria-label="个人中心概览">
        <div className={css.profileHeroText}>
          <span className={css.profileHeroEyebrow}>公共中心 · 个人中心</span>
          <h2 className={css.profileHeroTitle}>个人资料与权限概览</h2>
        </div>
        <div className={css.profileKpis} aria-label="个人中心统计">
          <article className={css.profileKpi}>
            <span className={css.profileKpiIcon} aria-hidden><IconUserOutlineRegular size={18} aria-hidden /></span>
            <div className={css.profileKpiBody}><span>主岗任职</span><strong>{primaryCount}</strong><small>当前生效主岗</small></div>
          </article>
          <article className={css.profileKpi}>
            <span className={css.profileKpiIcon} aria-hidden><IconLayersOutlineRegular size={18} aria-hidden /></span>
            <div className={css.profileKpiBody}><span>兼任任职</span><strong>{concurrentCount}</strong><small>当前生效兼任</small></div>
          </article>
          <article className={css.profileKpi}>
            <span className={css.profileKpiIcon} aria-hidden><IconCheckCircleOutlineRegular size={18} aria-hidden /></span>
            <div className={css.profileKpiBody}><span>权限编码</span><strong>{permissionCount}</strong><small>只读权限清单</small></div>
          </article>
        </div>
      </section>
      <BasicSection model={model.basic} />
      <div className={css.profileGrid}>
        <div className={css.profileColumn}>
          <PositionsSection model={model.positions} />
        </div>
        <div className={css.profileColumn}>
          <TenantSection model={model.tenant} />
          <AccessSection model={model.access} />
        </div>
      </div>
    </div>
  )
}
