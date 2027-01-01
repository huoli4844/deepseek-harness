/**
 * 组织架构右侧详情展示组件：按选中部门、人员或未匹配分组展示只读属性。
 *
 * 纯展示组件，只消费视图模型；不请求数据、不提供编辑或删除动作。
 */
import type { OrganizationSelectionModel } from '../organization-viewmodel.ts'
import { FieldCard, InfoField, publicCenterCss as css, SectionCard, SectionNotice } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { OrgAvatar } from './OrgAvatar.tsx'

/** 组织架构右侧详情展示属性。 */
export interface OrganizationDetailProps {
  readonly selected: OrganizationSelectionModel
}

/** 渲染选中部门、未匹配分组或人员头部；人员头部始终展示头像（无图回退首字）。 */
function DetailHeader({ name, parentName, tag, avatar, showAvatar }: {
  readonly name: string
  readonly parentName?: string | undefined
  readonly tag?: string | undefined
  readonly avatar?: string | undefined
  readonly showAvatar?: boolean | undefined
}) {
  return (
    <div className={showAvatar === true ? `${css.selectedHeader} ${css.selectedHeaderPerson}` : css.selectedHeader}>
      {showAvatar === true && <OrgAvatar name={name} src={avatar} large />}
      <strong className={css.selectedName}>{name}</strong>
      {parentName !== undefined && <span className={css.tag}>上级部门：{parentName}</span>}
      {tag !== undefined && <span className={css.tag}>{tag}</span>}
    </div>
  )
}

/**
 * 渲染当前选中节点的属性详情。
 * @param props - 右侧选中模型。
 * @returns 右侧详情区块元素。
 */
export function OrganizationDetail({ selected }: OrganizationDetailProps) {
  if (selected.kind === 'none') {
    return (
      <SectionCard title="人员信息" note="点击左侧组织架构中的部门或人员节点查看对应信息。">
        <dl className={css.fieldList}>
          <InfoField label="选中人员" field={selected.placeholder} />
        </dl>
      </SectionCard>
    )
  }
  if (selected.kind === 'department') {
    const department = selected.department
    return (
      <SectionCard title="部门信息" note="来源：组织部门树与组织成员列表；仅展示负责人与成员统计。" className={css.orgDetailPanel}>
        <div className={css.stackTight}>
          <DetailHeader name={department.name} parentName={department.parentName} />
          <div className={css.metricGrid}>
            <FieldCard label="部门负责人" field={department.leader} />
            {selected.countsState === 'ready'
              ? (
                <>
                  <FieldCard label="直属成员数" field={department.directMembers} />
                  <FieldCard label="包含下级成员数" field={department.totalMembers} />
                </>
              )
              : null}
          </div>
          {selected.countsState !== 'ready' && (
            <SectionNotice state={selected.countsState} what="部门成员统计" />
          )}
        </div>
      </SectionCard>
    )
  }
  if (selected.kind === 'unassigned') {
    return (
      <SectionCard title="未匹配到部门" note="未匹配到部门的成员归入根节点统一展示。" className={css.orgDetailPanel}>
        <div className={css.stackTight}>
          <DetailHeader name={selected.group.name} />
          <div className={css.metricGrid}>
            <FieldCard label="成员数" field={selected.group.memberCount} />
          </div>
          <p className={css.hint}>{selected.group.note}</p>
        </div>
      </SectionCard>
    )
  }
  const person = selected.person
  return (
    <SectionCard title="人员信息" note="来源：组织成员列表；展示人员账号、部门、角色、状态与基础资料，仅只读展示。" className={css.orgDetailPanel}>
      <div className={css.stackTight}>
        <DetailHeader name={person.name} tag={person.statusLabel} avatar={person.avatar} showAvatar />
        <dl className={css.fieldGrid}>
          {person.fields.map(field => (
            <InfoField key={field.id} label={field.label} field={field.field} />
          ))}
        </dl>
      </div>
    </SectionCard>
  )
}
