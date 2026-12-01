/** 人员画像与个人信息面板：仅展示成员接口已有字段，不推断能力或经历。 */
import { Button, IconEditOutlineRegular, IconTrashOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { WorkbenchT } from '../../app/page-api.ts'
import type { OrganizationMember } from './organization-model.ts'
import css from './organization.module.css'

/** 渲染当前选中成员的身份画像与联系信息。 */
export function OrganizationMemberProfile({ member, department, t, pending, onEdit, onDelete }: {
  readonly member: OrganizationMember | undefined
  readonly department: string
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
    <section className={css.profileCard}>
      <h3>{t('organization.portrait')}</h3>
      <div className={css.profileFact}><span>{t('organization.department')}</span><strong>{department}</strong></div>
      <div className={css.profileFact}><span>{t('organization.role')}</span>
        <div className={css.roleTags}>{member.roles.length > 0
          ? member.roles.map(role => <span key={role}>{role}</span>) : <strong>—</strong>}</div></div>
      <p className={css.profileNote}>{t('organization.portraitScope')}</p>
    </section>
    <section className={css.profileCard}>
      <h3>{t('organization.personalInfo')}</h3>
      <div className={css.profileFact}><span>{t('organization.memberName')}</span><strong>{displayName}</strong></div>
      <div className={css.profileFact}><span>{t('organization.username')}</span><strong>{member.username || '—'}</strong></div>
      <div className={css.profileFact}><span>{t('organization.phone')}</span><strong>{member.phone || '—'}</strong></div>
      <div className={css.profileFact}><span>{t('organization.email')}</span><strong>{member.email || '—'}</strong></div>
    </section>
    <div className={css.profileActions}>
      <Button size="sm" variant="outline" disabled={pending} icon={<IconEditOutlineRegular size={16} />}
        onClick={() => { onEdit(member) }}>{t('organization.edit')}</Button>
      <Button size="sm" variant="outline" disabled={pending} icon={<IconTrashOutlineRegular size={16} />}
        onClick={() => { onDelete(member) }}>{t('organization.delete')}</Button>
    </div>
  </section>
}
