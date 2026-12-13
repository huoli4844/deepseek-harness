/** 人员画像与个人信息面板：仅展示成员接口已有字段，不推断能力或经历。 */
import { Button, IconEditOutlineRegular, IconTrashOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { WorkbenchT } from '../../app/page-api.ts'
import type { OrganizationMember } from './organization-model.ts'
import type { MemberPosition } from './organization-portrait-api.ts'
import { organizationTime } from './organization-viewmodel.ts'
import css from './organization.module.css'

/** 渲染当前选中成员的身份画像与联系信息。 */
export function OrganizationMemberProfile({ member, department, positions, positionError, t, pending, onEdit, onDelete }: {
  readonly member: OrganizationMember | undefined
  readonly department: string
  readonly positions: readonly MemberPosition[] | undefined
  readonly positionError: boolean
  readonly t: WorkbenchT
  readonly pending: boolean
  readonly onEdit: (member: OrganizationMember) => void
  readonly onDelete: (member: OrganizationMember) => void
}) {
  if (member === undefined) return <section className={css.profilePane}>
    <p className={css.profileEmpty}>{t('organization.selectPerson')}</p>
  </section>
  const displayName = member.nickname || member.username
  return <section className={css.profilePane} aria-label={t('organization.profile')}>
    <div className={css.profileHero}>
      <span className={css.profileAvatar} aria-hidden="true">{displayName.slice(0, 1)}</span>
      <div><strong>{displayName}</strong><span>{department}</span></div>
      <span className={member.status === 1 ? css.statusActive : css.statusInactive}>
        {t(member.status === 1 ? 'organization.active' : 'organization.inactive')}</span>
    </div>
    <div className={css.profileColumns}><section className={css.profileCard}>
      <h3>{t('organization.personalInfo')}</h3>
      <div className={css.profileFact}><span>{t('organization.memberName')}</span><strong>{displayName}</strong></div>
      <div className={css.profileFact}><span>{t('organization.username')}</span><strong>{member.username || '—'}</strong></div>
      {member.tenantUsername && <div className={css.profileFact}><span>{t('organization.tenantUsername')}</span>
        <strong>{member.tenantUsername}</strong></div>}
      <div className={css.profileFact}><span>{t('organization.phone')}</span><strong>{member.phone || '—'}</strong></div>
      <div className={css.profileFact}><span>{t('organization.email')}</span><strong>{member.email || '—'}</strong></div>
      {organizationTime(member.createdAt) && <div className={css.profileFact}><span>{t('organization.accountCreated')}</span>
        <strong>{organizationTime(member.createdAt)}</strong></div>}
      {organizationTime(member.updatedAt) && <div className={css.profileFact}><span>{t('organization.accountUpdated')}</span>
        <strong>{organizationTime(member.updatedAt)}</strong></div>}
    </section>
    <section className={css.profileCard}>
      <h3>{t('organization.portrait')}</h3>
      <div className={css.profileFact}><span>{t('organization.department')}</span><strong>{department}</strong></div>
      <div className={css.profileFact}><span>{t('organization.role')}</span>
        <div className={css.roleTags}>{member.roles.length > 0
          ? member.roles.map(role => <span key={role}>{role}</span>) : <strong>—</strong>}</div></div>
      <div className={css.profileFact}><span>{t('organization.status')}</span>
        <strong>{t(member.status === 1 ? 'organization.active' : 'organization.inactive')}</strong></div>
      <h3>{t('organization.positionAssignments')}</h3>
      {positions === undefined ? <p className={css.profileNote}>{t('organization.positionLoading')}</p>
        : positionError ? <p className={css.profileNote}>{t('organization.positionError')}</p>
          : positions.length === 0 ? <p className={css.profileNote}>{t('organization.positionEmpty')}</p>
            : positions.map((position, index) => <div className={css.positionEntry} key={`${position.name}-${index}`}>
              <strong>{position.name}</strong>{position.primary && <span>{t('organization.primaryPosition')}</span>}
              {position.category && <small>{t('organization.positionCategory')} · {position.category}</small>}
              {position.level && <small>{t('organization.positionLevel')} · {position.level}</small>}
              {(position.startDate || position.endDate) && <small>{t('organization.positionPeriod')} ·
                {' '}{position.startDate || '—'} — {position.endDate || '—'}</small>}
            </div>)}
      <p className={css.profileNote}>{t('organization.portraitScope')}</p>
    </section></div>
    <div className={css.profileActions}>
      <Button size="sm" variant="outline" disabled={pending} icon={<IconEditOutlineRegular size={16} />}
        onClick={() => { onEdit(member) }}>{t('organization.edit')}</Button>
      <Button size="sm" variant="outline" disabled={pending} icon={<IconTrashOutlineRegular size={16} />}
        onClick={() => { onDelete(member) }}>{t('organization.delete')}</Button>
    </div>
  </section>
}
