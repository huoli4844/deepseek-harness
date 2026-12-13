/**
 * 个人资料页：当前用户的基础信息与工作台档案。
 * 纯展示组件；数据来自视图模型，文案来自命名空间翻译函数。
 */
import type { ReactNode } from 'react'
import type { TranslateNS } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { IdentityField, IdentityFieldTier, IdentityLocaleKey, IdentityViewModel } from '../model.ts'
import css from '../identity.module.css'

/** 工作台命名空间的翻译函数。 */
export type IdentityT = TranslateNS<'yuanshu.workbench'>

/** 档位 → 文案 key。 */
function tierKey(tier: IdentityFieldTier): IdentityLocaleKey {
  return tier === 'live' ? 'profile.tier.live'
    : tier === 'demo' ? 'profile.tier.demo'
      : 'profile.tier.missing'
}

/** 单行字段：标签、值与来源档位。 */
function FieldLine({ label, value, t }: {
  readonly label: string
  readonly value: IdentityField<string>
  readonly t: IdentityT
}) {
  return <div className={css.fieldLine}>
    <span className={css.fieldLabel}>{label}</span>
    <span className={value.value === undefined ? css.fieldValueEmpty : css.fieldValue}>
      {value.value ?? t('profile.value.unknown')}
    </span>
    <small className={css.fieldTier}>{t(tierKey(value.tier))}</small>
  </div>
}

/** 通用区块。 */
function Section({ title, children }: {
  readonly title: string
  readonly children: ReactNode
}) {
  return <section className={css.section} aria-label={title}>
    <h3 className={css.sectionTitle}>{title}</h3>
    {children}
  </section>
}

/** 各分区块包含的字段 id（与视图模型 buildProfile 的 id 对应）。 */
const SECTIONS: readonly { readonly titleKey: IdentityLocaleKey; readonly ids: readonly string[] }[] = [
  { titleKey: 'profile.section.basic', ids: ['name', 'username', 'id', 'role', 'employeeNo', 'tenure', 'accountCreated'] },
  { titleKey: 'profile.section.org', ids: ['department', 'position', 'supervisor', 'tenant'] },
  { titleKey: 'profile.section.contact', ids: ['email', 'phone'] },
]

/** 渲染个人资料页；不展示权限目录。 */
export function ProfileScreen({ model, t }: {
  readonly model: IdentityViewModel
  readonly t: IdentityT
}) {
  const { profile } = model
  return <div className={css.screen}>
    <div className={css.columns}>
      {SECTIONS.map((section) => {
        const entries = profile.filter(entry => section.ids.includes(entry.id))
        if (entries.length === 0) return null
        return <Section key={section.titleKey} title={t(section.titleKey)}>
          <div className={css.fieldGrid}>
            {entries.map(entry => <FieldLine
              key={entry.id}
              label={t(entry.labelKey)}
              value={entry.field}
              t={t}
            />)}
          </div>
        </Section>
      })}
    </div>

    {/* 保留岗位描述原有的分号与换行分段。 */}
    <Section title={t('profile.section.duty')}>
      {model.duty.value === undefined
        ? <p className={css.fieldValueEmpty}>{t('profile.value.unknown')}</p>
        : <ul className={css.dutyList}>
          {model.duty.value
            .split(/[；;\n]+/u)
            .map(item => item.trim())
            .filter(item => item !== '')
            .map((item, index) => <li key={index}>{item}</li>)}
        </ul>}
    </Section>

    {/* 数据更新时间只在抓到真实时间时显示，避免出现占位符。 */}
    {model.fetchedAt !== undefined && <footer className={css.freshness}>
      {t('profile.label.updatedAt')}: {model.fetchedAt}
    </footer>}
  </div>
}
