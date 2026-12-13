/** 线上项目管理分区的项目卡列表：消费宿主聚合的 ProjectCard 数据，按「一项目一卡片」渲染预算、成本执行、
 * 工时、所处节点、计划交付与下一节点等信息。纯展示组件，不做数据请求，也不改写后台枚举值。 */
import { Tag } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { WorkbenchKey } from '../../core/locales/locales.ts'
import type { WorkbenchT } from '../../app/page-api.ts'
import cardCss from './project-cards.module.css'

/** 与宿主 project-cards.ts 契约一致的项目卡数据（字段对齐 /api/v1/apps/shaoshi/projects 系列）。 */
export interface ProjectCardData {
  readonly code: string
  readonly name: string
  readonly stage: string
  readonly status: string
  readonly priority?: string
  readonly riskLevel?: string
  readonly managerName?: string
  readonly startDate?: string
  readonly endDate?: string
  readonly budgetAmount?: number
  readonly contractAmount?: number
  readonly progressPercent?: number
  readonly budgetTotal?: number
  readonly actualTotal?: number
  readonly laborHours?: number
  readonly laborCost?: number
  readonly milestoneTotal?: number
  readonly milestoneDone?: number
  /** 逾期节点数：计划日期已过且未完成的里程碑。 */
  readonly overdueMilestones?: number
  readonly nextMilestone?: { readonly name: string; readonly planDate?: string }
}

/** 后台 prj_projects 枚举的显示翻译键：未知枚举值回退原始编码展示。 */
const STAGE_KEYS: Record<string, WorkbenchKey> = {
  initiation: 'prj.stage.initiation', planning: 'prj.stage.planning', design: 'prj.stage.design',
  execution: 'prj.stage.execution', monitoring: 'prj.stage.monitoring', acceptance: 'prj.stage.acceptance',
  closure: 'prj.stage.closure',
}
const STATUS_KEYS: Record<string, WorkbenchKey> = {
  draft: 'prj.status.draft', active: 'prj.status.active', paused: 'prj.status.paused',
  completed: 'prj.status.completed', closed: 'prj.status.closed',
}
const RISK_KEYS: Record<string, WorkbenchKey> = {
  low: 'prj.risk.low', medium: 'prj.risk.medium', high: 'prj.risk.high',
}

/** 状态徽标浅底色类的静态映射（CSS Module 不支持动态键名；类名可能为 undefined，className 可直接消费）。 */
const TAG_TONE_CLASS: Record<'ok' | 'warn' | 'info' | 'danger', string | undefined> = {
  ok: cardCss.tagToneOk, warn: cardCss.tagToneWarn, info: cardCss.tagToneInfo, danger: cardCss.tagToneDanger,
}

/** 数据字体语义色类的静态映射。 */
const TONE_TEXT_CLASS: Record<'ok' | 'warn' | 'danger', string | undefined> = {
  ok: cardCss.toneOk, warn: cardCss.toneWarn, danger: cardCss.toneDanger,
}

/** 项目状态的三档语义色：进行中=绿（正常推进）、暂停/草稿=橙（停滞预警）、已完成=蓝（中性收束）。 */
const STATUS_TONES: Record<string, 'ok' | 'warn' | 'info'> = {
  active: 'ok', paused: 'warn', draft: 'warn', completed: 'info',
}

/** 风险等级语义色：高=红、中=橙、低=绿。 */
const RISK_TONES: Record<string, 'ok' | 'warn' | 'danger'> = {
  low: 'ok', medium: 'warn', high: 'danger',
}

/** 金额以元为单位展示，保留千分位；缺失时回退占位符规则。 */
function formatAmount(value: number | undefined, fallback: string): string {
  return value === undefined ? fallback : `¥${value.toLocaleString('zh-CN')}`
}

/** 渲染单张项目卡。 */
function ProjectCard({ t, card, selected, onSelect }: {
  readonly t: WorkbenchT
  readonly card: ProjectCardData
  readonly selected: boolean
  readonly onSelect: (code: string) => void
}) {
  const stageKey = STAGE_KEYS[card.stage]
  const stage = stageKey === undefined ? card.stage : t(stageKey)
  const statusKey = STATUS_KEYS[card.status]
  const status = statusKey === undefined ? card.status : t(statusKey)
  const riskValue = card.riskLevel === undefined ? undefined : RISK_KEYS[card.riskLevel]
  const risk = riskValue === undefined ? card.riskLevel : t(riskValue)
  const statusTone = STATUS_TONES[card.status]
  return <li className={cardCss.homeProjectCard} aria-label={card.name}>
    <button type="button" className={cardCss.homeProjectCardSelect} aria-pressed={selected}
      onClick={() => { onSelect(card.code) }}>
      <div className={cardCss.homeProjectCardHead}>
        <strong>{card.name}</strong>
        <span title={card.status} className={statusTone === undefined ? undefined : TAG_TONE_CLASS[statusTone]}>
          <Tag>{status}</Tag>
        </span>
      </div>
      <small className={cardCss.homeProjectCardMeta}>
        {[card.code, card.managerName !== undefined ? `${t('prj.card.manager')} ${card.managerName}` : undefined,
          card.startDate !== undefined || card.endDate !== undefined
            ? t('prj.card.period', { start: card.startDate ?? '— — —', end: card.endDate ?? '— — —' })
            : undefined].filter(Boolean).join(' · ')}
      </small>
      <div className={cardCss.homeProjectCardBrief}>
        <span>{t('prj.card.stage')} {stage}</span>
        <span>{t('prj.card.risk')} <b className={RISK_TONES[card.riskLevel ?? ''] === undefined ? undefined : TONE_TEXT_CLASS[RISK_TONES[card.riskLevel ?? ''] ?? 'ok']}>{risk ?? '— — —'}</b></span>
      </div>
      {card.progressPercent !== undefined && <div className={cardCss.homeProjectCardProgress} aria-label={t('prj.card.progress')}>
        <span className={cardCss.progressTrack}><span style={{ width: `${Math.min(100, Math.max(0, card.progressPercent))}%` }} /></span>
        <small>{card.progressPercent}%</small>
      </div>}
      <div className={cardCss.homeProjectCardBrief}>
        <span>{t('prj.card.contract')} {formatAmount(card.contractAmount, '— — —')}</span>
        <span>{t('prj.card.delivery')} {card.endDate ?? '— — —'}</span>
      </div>
    </button>
  </li>
}

/** 渲染项目卡网格；数据缺失的字段按占位符规则展示。 */
export function ProjectCardList({ t, cards, selectedCode, onSelect }: {
  readonly t: WorkbenchT
  readonly cards: readonly ProjectCardData[]
  readonly selectedCode: string
  readonly onSelect: (code: string) => void
}) {
  return <ul className={cardCss.homeProjectCards} aria-label={t('project.operations.portfolio')}>
    {cards.map(card => <ProjectCard key={card.code} t={t} card={card}
      selected={selectedCode === card.code} onSelect={onSelect} />)}
  </ul>
}
