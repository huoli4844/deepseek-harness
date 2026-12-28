/** 招聘进展视图：展示应聘阶段分布、面试安排与 Offer 带宽/有效期核对，只用现有单据字段。 */
import { useCallback, useMemo, useState } from 'react'
import { ListPagination, pageWindow } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { HrDerivedFrame } from './HrDerivedFrame.tsx'
import { HrQuickActions } from './HrQuickActions.tsx'
import { useHrOpenRecord } from './hr-domain-navigation.tsx'
import {
  dateOnly, fieldDisplay, formatCents, localDateText, numericValue, rowId, scalarText, statusRaw, statusText,
} from './hr-derived-utils.ts'
import type { HrRecordRow, HrResourceSchema } from './hr-resource-model.ts'
import { useHrDerivedRows } from './useHrDerivedRows.ts'
import css from './hr-derived-views.module.css'

const RESOURCES = ['applications', 'candidates', 'interviews', 'offers'] as const
const CLOSED_OFFER = new Set(['DECLINED', 'WITHDRAWN', 'CLOSED', 'ONBOARDED'])

function candidateName(row: HrRecordRow, candidates: ReadonlyMap<string, HrRecordRow>, schema: HrResourceSchema | undefined): string {
  const label = fieldDisplay(schema, row, 'candidate_id')
  if (label !== undefined) return label
  const id = scalarText(row.candidate_id)
  const candidate = id === undefined ? undefined : candidates.get(id)
  return (candidate === undefined ? undefined : fieldDisplay(schema, candidate, 'name')) ?? (id === undefined ? '候选人未知' : `候选人 #${id}`)
}

/**
 * 展示招聘阶段分布、面试待办与 Offer 带宽核对。
 * @param props - 后台人力 schema 映射与可选的今天日期。
 * @returns 招聘进展视图。
 */
export function HrRecruitmentProgress({ schemaMap, today }: {
  readonly schemaMap: Readonly<Record<string, HrResourceSchema>>
  readonly today?: string | undefined
}) {
  const { state, rows, reload } = useHrDerivedRows(RESOURCES)
  const openRecord = useHrOpenRecord()
  const todayText = today ?? localDateText()
  const [query, setQuery] = useState('')
  const [stageFilter, setStageFilter] = useState('')
  const [offerFilter, setOfferFilter] = useState<'all' | 'over-band' | 'expired'>('all')
  const [applicationPage, setApplicationPage] = useState(1)
  const [interviewPage, setInterviewPage] = useState(1)
  const [offerPage, setOfferPage] = useState(1)
  const model = useMemo(() => {
    const applications = rows.applications ?? []
    const candidates = new Map((rows.candidates ?? []).flatMap((row) => {
      const id = rowId(row)
      return id === undefined ? [] : [[id, row] as const]
    }))
    const interviews = rows.interviews ?? []
    const offers = rows.offers ?? []
    const applicationById = new Map(applications.flatMap((row) => {
      const id = rowId(row)
      return id === undefined ? [] : [[id, row] as const]
    }))
    const appSchema = schemaMap.applications
    const interviewSchema = schemaMap.interviews
    const offerSchema = schemaMap.offers
    const stageOrder = appSchema?.states ?? [...new Set(applications
      .map(row => statusRaw(appSchema, row))
      .filter((value): value is string => value !== undefined))]
    const stages = stageOrder.map(value => ({
      value,
      label: appSchema?.statusLabels[value] ?? value,
      count: applications.filter(row => statusRaw(appSchema, row) === value).length,
    }))
    const applicationRows = [...applications].sort((left, right) =>
      (scalarText(right.last_followed_at) ?? '').localeCompare(scalarText(left.last_followed_at) ?? '')).map((row) => {
      const id = rowId(row) ?? ''
      return {
        key: id,
        keyword: scalarText(row.application_no) ?? '',
        candidate: candidateName(row, candidates, schemaMap.candidates),
        stageValue: statusRaw(appSchema, row) ?? '',
        stage: statusText(appSchema, row) ?? '阶段未知',
        request: fieldDisplay(appSchema, row, 'request_id') ?? '—',
        recruiter: fieldDisplay(appSchema, row, 'recruiter_user_id') ?? '未填写',
        match: fieldDisplay(appSchema, row, 'match_score') ?? '—',
        followed: scalarText(row.last_followed_at)?.slice(0, 16).replace('T', ' ') ?? '—',
      }
    })
    const interviewRows = interviews.map((row) => {
      const applicationId = scalarText(row.application_id)
      const application = applicationId === undefined ? undefined : applicationById.get(applicationId)
      const candidate = application === undefined ? '候选人未知'
        : candidateName(application, candidates, schemaMap.candidates)
      const scheduled = dateOnly(row.scheduled_at)
      const feedbackDue = dateOnly(row.feedback_due_at)
      const open = statusRaw(interviewSchema, row) === 'SCHEDULED'
      const feedbackOverdue = open && feedbackDue !== undefined && feedbackDue < todayText
      return {
        key: rowId(row) ?? '',
        keyword: scalarText(row.interview_no) ?? '',
        candidate,
        no: fieldDisplay(interviewSchema, row, 'interview_no') ?? `#${rowId(row) ?? ''}`,
        scheduled,
        interviewer: fieldDisplay(interviewSchema, row, 'interviewer_user_id') ?? '未指定',
        stage: fieldDisplay(interviewSchema, row, 'stage_code') ?? '—',
        statusLabel: statusText(interviewSchema, row) ?? '状态未知',
        feedbackDue,
        open,
        upcoming: open && scheduled !== undefined && scheduled >= todayText,
        feedbackOverdue,
      }
    }).sort((left, right) => (left.scheduled ?? '9999').localeCompare(right.scheduled ?? '9999'))
    const openInterviews = interviewRows.filter(row => row.open)
    const offerRows = offers.map((row) => {
      const proposed = numericValue(row.proposed_salary_cents)
      const band = numericValue(row.salary_band_cents)
      const bandState = proposed === undefined || band === undefined ? '待核实'
        : proposed > band ? '超带宽上限' : '带宽内'
      const expiry = dateOnly(row.expiration_date)
      const rawStatus = statusRaw(offerSchema, row)
      const expired = expiry !== undefined && expiry < todayText && !CLOSED_OFFER.has(rawStatus ?? '')
      return {
        key: rowId(row) ?? '',
        keyword: scalarText(row.offer_no) ?? '',
        candidate: fieldDisplay(offerSchema, row, 'candidate_id') ?? '候选人未知',
        no: fieldDisplay(offerSchema, row, 'offer_no') ?? `#${rowId(row) ?? ''}`,
        proposed: formatCents(row.proposed_salary_cents),
        band: formatCents(row.salary_band_cents),
        bandState,
        expiry,
        expired,
        statusLabel: statusText(offerSchema, row) ?? '状态未知',
        planned: dateOnly(row.planned_start_date),
        letter: row.letter_file_id !== null && row.letter_file_id !== undefined && row.letter_file_id !== '',
        signed: row.signed_file_id !== null && row.signed_file_id !== undefined && row.signed_file_id !== '',
      }
    })
    return {
      stages, applicationRows, openInterviews, offerRows,
      summary: {
        applications: applications.length,
        interviewsOpen: openInterviews.length,
        feedbackOverdue: openInterviews.filter(row => row.feedbackOverdue).length,
        offersOverBand: offerRows.filter(row => row.bandState === '超带宽上限').length,
        offersExpired: offerRows.filter(row => row.expired).length,
      },
    }
  }, [rows, schemaMap, todayText])
  const keyword = query.trim().toLowerCase()
  const matched = (value: string): boolean => keyword === '' || value.toLowerCase().includes(keyword)
  const shownApplications = model.applicationRows.filter(row =>
    (stageFilter === '' || row.stageValue === stageFilter)
    && matched([row.candidate, row.stage, row.request, row.recruiter].join(' ')))
  const shownInterviews = model.openInterviews.filter(row =>
    matched([row.candidate, row.no, row.interviewer, row.stage, row.statusLabel].join(' ')))
  const shownOffers = model.offerRows.filter(row =>
    (offerFilter === 'all'
      || (offerFilter === 'over-band' && row.bandState === '超带宽上限')
      || (offerFilter === 'expired' && row.expired))
    && matched([row.candidate, row.no, row.statusLabel].join(' ')))
  const applicationRange = pageWindow(shownApplications.length, applicationPage)
  const pageApplications = shownApplications.slice(applicationRange.start, applicationRange.end)
  const interviewRange = pageWindow(shownInterviews.length, interviewPage)
  const pageInterviews = shownInterviews.slice(interviewRange.start, interviewRange.end)
  const offerRange = pageWindow(shownOffers.length, offerPage)
  const pageOffers = shownOffers.slice(offerRange.start, offerRange.end)
  const changeApplicationPage = useCallback((next: number) => { setApplicationPage(next) }, [])
  const changeInterviewPage = useCallback((next: number) => { setInterviewPage(next) }, [])
  const changeOfferPage = useCallback((next: number) => { setOfferPage(next) }, [])
  const resetPages = (): void => { setApplicationPage(1); setInterviewPage(1); setOfferPage(1) }

  return <HrDerivedFrame title="招聘进展" state={state} reload={reload}
    description="汇总应聘阶段分布、面试待办与 Offer 带宽和有效期核对；带宽判定只比较拟薪与薪酬档位金额字段。">
    <HrQuickActions title="招聘快捷办理"
      description="从候选人、应聘记录、面试到录用单和入职需求，按需打开表单；保存后自动刷新本视图。"
      schemaMap={schemaMap} onSaved={reload}
      actions={[
        { id: 'candidate', label: '新增候选人', resource: 'candidates',
          description: '登记候选人基本信息、应聘岗位与招聘来源。',
          includeFields: ['candidate_no', 'name', 'position_id', 'request_id', 'source', 'contact_phone', 'email',
            'current_city', 'current_company', 'current_job_title', 'education', 'experience_years', 'referrer_user_id',
            'privacy_consented_at', 'privacy_consent_file_id', 'resume_file_id', 'notes'] },
        { id: 'application', label: '新建应聘记录', resource: 'applications',
          description: '把候选人与入职需求关联到具体岗位应聘流程。',
          includeFields: ['application_no', 'candidate_id', 'request_id', 'recruiter_user_id', 'education_level',
            'experience_years', 'match_score', 'referrer_user_id'] },
        { id: 'interview', label: '安排面试', resource: 'interviews',
          description: '为应聘记录登记面试时间、面试官与反馈截止时间。',
          includeFields: ['interview_no', 'application_id', 'interviewer_user_id', 'scheduled_at', 'feedback_due_at',
            'meeting_location', 'stage_code'] },
        { id: 'offer', label: '创建录用单', resource: 'offers',
          description: '为候选人创建录用单并登记岗位、拟定薪酬与计划到岗日期。',
          includeFields: ['candidate_id', 'offer_no', 'application_id', 'position_id', 'planned_start_date',
            'proposed_salary_cents', 'salary_band_cents', 'salary_basis', 'expiration_date', 'probation_salary_percent'] },
        { id: 'onboarding-request', label: '发起入职需求', resource: 'onboarding-requests',
          description: '登记需求部门、岗位、编制人数与期望到岗日期。',
          includeFields: ['request_no', 'department_id', 'position_id', 'headcount', 'planned_start_date',
            'employment_type', 'job_grade', 'salary_min_cents', 'salary_max_cents', 'hr_owner_user_id',
            'hiring_manager_user_id', 'responsibilities', 'skills_required'] },
      ]} />
    <div className={css.statGrid}>
      <div className={css.stat}><span>应聘记录</span><strong>{model.summary.applications}</strong><small>当前账号可见范围</small></div>
      <div className={css.stat}><span>待进行面试</span><strong>{model.summary.interviewsOpen}</strong><small>状态为已安排的面试</small></div>
      <div className={css.stat}><span>面试反馈超期</span><strong>{model.summary.feedbackOverdue}</strong><small>反馈截止日早于今天且未完成</small></div>
      <div className={css.stat}><span>Offer 超带宽</span><strong>{model.summary.offersOverBand}</strong><small>拟薪高于薪酬档位金额</small></div>
      <div className={css.stat}><span>Offer 已过期</span><strong>{model.summary.offersExpired}</strong><small>有效期早于今天且未关闭</small></div>
    </div>
    <div className={css.toolbar}>
      <label>搜索<input type="search" aria-label="搜索招聘单据" placeholder="按候选人、单号、面试官或负责人搜索"
        value={query} onChange={(event) => { setQuery(event.target.value); resetPages() }} /></label>
      <span className={css.hint}>应聘 {shownApplications.length}/{model.applicationRows.length}
        {' · '}面试 {shownInterviews.length}/{model.openInterviews.length}
        {' · '}录用 {shownOffers.length}/{model.offerRows.length}</span>
    </div>
    {model.stages.length > 0 && <section className={css.panel} aria-label="应聘阶段分布">
      <div className={css.toolbar}>
        <strong>应聘阶段分布</strong>
        <span className={css.hint}>点击阶段可筛选下方应聘记录</span>
        {stageFilter !== '' && <button type="button" className={css.actionButton}
          onClick={() => { setStageFilter(''); resetPages() }}>清除阶段筛选</button>}
      </div>
      <div className={css.statGrid}>{model.stages.map(stage => <button type="button"
        className={`${css.stat} ${css.stageButton}`} key={stage.value} aria-pressed={stageFilter === stage.value}
        onClick={() => { setStageFilter(previous => previous === stage.value ? '' : stage.value); resetPages() }}>
        <span>{stage.label}</span><strong>{stage.count}</strong><small>岗位应聘记录</small>
      </button>)}</div>
    </section>}
    <section className={css.panel} aria-label="岗位应聘记录">
      <div className={css.toolbar}>
        <strong>岗位应聘记录</strong>
        <span className={css.hint}>共 {shownApplications.length} / {model.applicationRows.length} 条</span>
      </div>
      {model.applicationRows.length === 0 ? <p className={css.hint}>暂无岗位应聘记录。</p>
        : shownApplications.length === 0 ? <p className={css.hint}>没有匹配的应聘记录。</p> : <>
          <div className={css.tableWrap}>
            <table className={css.table}>
              <thead><tr>
                <th>候选人</th><th>招聘阶段</th><th>岗位入职需求</th><th>招聘负责人</th><th>匹配分</th><th>最近跟进</th>
                {openRecord !== undefined && <th>操作</th>}
              </tr></thead>
              <tbody>{pageApplications.map(row => <tr key={row.key}>
                <td>{row.candidate}</td><td>{row.stage}</td><td>{row.request}</td>
                <td>{row.recruiter}</td><td>{row.match}</td><td>{row.followed}</td>
                {openRecord !== undefined && <td><button type="button" className={css.actionButton}
                  onClick={() => { openRecord('applications', row.keyword) }}>查看单据</button></td>}
              </tr>)}</tbody>
            </table>
          </div>
          <ListPagination page={applicationRange.page} pageCount={applicationRange.pageCount}
            onPage={changeApplicationPage} ariaLabel="岗位应聘记录分页" />
        </>}
    </section>
    <section className={css.panel} aria-label="待进行面试">
      <div className={css.toolbar}>
        <strong>待进行面试</strong>
        <span className={css.hint}>共 {shownInterviews.length} / {model.openInterviews.length} 条</span>
      </div>
      {model.openInterviews.length === 0 ? <p className={css.hint}>当前没有待进行的面试安排。</p>
        : shownInterviews.length === 0 ? <p className={css.hint}>没有匹配的面试安排。</p> : <>
          <div className={css.tableWrap}>
            <table className={css.table}>
              <thead><tr>
                <th>面试时间</th><th>候选人</th><th>面试单号</th><th>面试官</th><th>阶段</th><th>状态</th><th>反馈截止</th>
                {openRecord !== undefined && <th>操作</th>}
              </tr></thead>
              <tbody>{pageInterviews.map(row => <tr key={row.key}>
                <td>{row.scheduled ?? '—'}</td><td>{row.candidate}</td><td>{row.no}</td><td>{row.interviewer}</td><td>{row.stage}</td>
                <td>{row.statusLabel}</td><td>{row.feedbackDue === undefined ? '—'
                  : row.feedbackOverdue ? <span className={css.tag} data-tone="danger">{row.feedbackDue} 已超期</span> : row.feedbackDue}</td>
                {openRecord !== undefined && <td><button type="button" className={css.actionButton}
                  onClick={() => { openRecord('interviews', row.keyword) }}>查看单据</button></td>}
              </tr>)}</tbody>
            </table>
          </div>
          <ListPagination page={interviewRange.page} pageCount={interviewRange.pageCount}
            onPage={changeInterviewPage} ariaLabel="待进行面试分页" />
        </>}
    </section>
    <section className={css.panel} aria-label="录用单核对">
      <div className={css.toolbar}>
        <strong>录用单核对</strong>
        <button type="button" className={css.actionButton} aria-pressed={offerFilter === 'all'}
          onClick={() => { setOfferFilter('all'); resetPages() }}>全部 {model.offerRows.length}</button>
        <button type="button" className={css.actionButton} aria-pressed={offerFilter === 'over-band'}
          onClick={() => { setOfferFilter('over-band'); resetPages() }}>超带宽 {model.summary.offersOverBand}</button>
        <button type="button" className={css.actionButton} aria-pressed={offerFilter === 'expired'}
          onClick={() => { setOfferFilter('expired'); resetPages() }}>已过期 {model.summary.offersExpired}</button>
        <span className={css.hint}>共 {shownOffers.length} / {model.offerRows.length} 条</span>
      </div>
      {model.offerRows.length === 0 ? <p className={css.hint}>暂无录用单。</p>
        : shownOffers.length === 0 ? <p className={css.hint}>没有匹配的录用单。</p> : <>
          <div className={css.tableWrap}>
            <table className={css.table}>
              <thead><tr>
                <th>候选人</th><th>录用单号</th><th>拟薪</th><th>薪酬档位</th><th>带宽判定</th>
                <th>有效期</th><th>状态</th><th>计划到岗</th><th>附函与签署</th>
                {openRecord !== undefined && <th>操作</th>}
              </tr></thead>
              <tbody>{pageOffers.map(row => <tr key={row.key}>
                <td>{row.candidate}</td><td>{row.no}</td><td>{row.proposed === undefined ? '—' : `${row.proposed} 元`}</td>
                <td>{row.band === undefined ? '—' : `${row.band} 元`}</td>
                <td><span className={css.tag} data-tone={row.bandState === '超带宽上限' ? 'danger' : row.bandState === '带宽内' ? 'accent' : undefined}>{row.bandState}</span></td>
                <td>{row.expiry === undefined ? '—' : row.expired ? <span className={css.tag} data-tone="warn">{row.expiry} 已过期</span> : row.expiry}</td>
                <td>{row.statusLabel}</td><td>{row.planned ?? '—'}</td>
                <td>{row.letter ? ' Offer 函件已关联' : ' Offer 函件未关联'} · {row.signed ? '签署凭证已关联' : '签署凭证未关联'}</td>
                {openRecord !== undefined && <td><button type="button" className={css.actionButton}
                  onClick={() => { openRecord('offers', row.keyword) }}>查看单据</button></td>}
              </tr>)}</tbody>
            </table>
          </div>
          <ListPagination page={offerRange.page} pageCount={offerRange.pageCount}
            onPage={changeOfferPage} ariaLabel="录用单核对分页" />
        </>}
      <p className={css.hint}>带宽判定仅比较拟薪与薪酬档位金额；未填写时不判定。审批、超带宽加签与发送以后台流程为准。</p>
    </section>
  </HrDerivedFrame>
}
