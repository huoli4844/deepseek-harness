/** 元枢市场后台条目管理弹窗容器：加载技能详情与字典，提交编辑和删除请求。 */
import { useCallback, useEffect, useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import type { AgentEditDraft, CatalogAdminTarget, DictOption, SkillDetail, SkillEditDraft } from './catalog-admin-model.ts'
import { deleteAgent, deleteSkill, fetchSkillDetail, listDictOptions, saveAgent, updateSkill } from './catalog-admin-source.ts'
import { agentDraftFromTarget, agentUpdatePayload, catalogAdminErrorMessage, skillDraftFromDetail,
  skillUpdatePayload, validateAgentDraft, validateSkillDraft } from './catalog-admin-viewmodel.ts'
import { CatalogAdminDialogView } from './CatalogAdminDialogView.tsx'

/** 后台技能或智能体管理弹窗属性。 */
export interface CatalogAdminDialogProps {
  readonly target: CatalogAdminTarget
  readonly onClose: (message?: string) => void
}

/**
 * 管理单个后台技能或智能体的编辑删除流程，写入成功后交由调用方刷新列表。
 * @param props - 操作目标与关闭回调。
 * @returns 管理弹窗。
 */
export function CatalogAdminDialog({ target, onClose }: CatalogAdminDialogProps) {
  const [detail, setDetail] = useState<SkillDetail>()
  const [skillDraft, setSkillDraft] = useState<SkillEditDraft>()
  const [agentDraft, setAgentDraft] = useState<AgentEditDraft | undefined>(() =>
    target.kind === 'agent' && target.mode === 'edit' ? agentDraftFromTarget(target) : undefined)
  const [categories, setCategories] = useState<readonly DictOption[]>([])
  const [loading, setLoading] = useState(target.kind === 'skill' && target.mode === 'edit')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const lifetime = useRef<AbortController | undefined>(undefined)
  const operation = useRef(false)
  const active = useCallback(() => lifetime.current?.signal.aborted === false, [])

  useEffect(() => {
    const controller = new AbortController()
    lifetime.current = controller
    if (target.kind !== 'skill' || target.mode !== 'edit') {
      return () => { controller.abort() }
    }
    void Promise.all([
      fetchSkillDetail(target.id, controller.signal),
      listDictOptions('skill_category', controller.signal).catch(() => [] as readonly DictOption[]),
    ]).then(([nextDetail, options]) => {
      if (!active()) return
      setDetail(nextDetail)
      setSkillDraft(skillDraftFromDetail(nextDetail))
      setCategories(options)
      setLoading(false)
    }).catch((cause: unknown) => {
      if (!active()) return
      setError(catalogAdminErrorMessage(cause, target))
      setLoading(false)
    })
    return () => { controller.abort() }
  }, [active, target])

  const operationSignal = useCallback(() => {
    const controller = lifetime.current
    if (controller === undefined) throw new Error('管理弹窗已关闭')
    return AbortSignal.any([controller.signal, AbortSignal.timeout(60_000)])
  }, [])

  const close = useCallback(() => {
    if (!operation.current) onClose()
  }, [onClose])

  const change = useCallback((event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value } = event.currentTarget
    if (target.kind === 'skill') {
      setSkillDraft(current => current === undefined ? current : { ...current, [name]: value })
    } else {
      setAgentDraft(current => current === undefined ? current : { ...current, [name]: value })
    }
  }, [target.kind])

  const submit = useCallback(async () => {
    if (operation.current || loading) return
    const label = target.kind === 'skill' ? '技能' : '智能体'
    let skillPayload: ReturnType<typeof skillUpdatePayload>
    let agentPayload: ReturnType<typeof agentUpdatePayload> | undefined
    if (target.mode === 'edit') {
      if (target.kind === 'skill') {
        if (detail === undefined || skillDraft === undefined) return
        const invalid = validateSkillDraft(skillDraft)
        if (invalid !== undefined) { setError(invalid); return }
        skillPayload = skillUpdatePayload(detail, skillDraft)
        if (skillPayload === undefined) { setError('未检测到需要保存的修改'); return }
      } else {
        if (agentDraft === undefined) return
        const invalid = validateAgentDraft(agentDraft)
        if (invalid !== undefined) { setError(invalid); return }
        agentPayload = agentUpdatePayload(target, agentDraft)
      }
    }
    operation.current = true
    setBusy(true)
    setError(undefined)
    try {
      if (target.mode === 'delete') {
        if (target.kind === 'skill') await deleteSkill(target.id, operationSignal())
        else await deleteAgent(target.id, operationSignal())
      } else if (target.kind === 'skill' && skillPayload !== undefined) {
        await updateSkill(target.id, skillPayload, operationSignal())
      } else if (agentPayload !== undefined) {
        await saveAgent(agentPayload, operationSignal())
      }
      if (!active()) return
      operation.current = false
      setBusy(false)
      onClose(target.mode === 'delete' ? `${label}已删除` : `${label}已保存`)
    } catch (cause) {
      operation.current = false
      if (active()) {
        setBusy(false)
        setError(catalogAdminErrorMessage(cause, target))
      }
    }
  }, [active, agentDraft, detail, loading, onClose, operationSignal, skillDraft, target])
  const submitAction = useCallback(() => { void submit() }, [submit])

  return <CatalogAdminDialogView target={target} loading={loading} busy={busy} error={error}
    skillDraft={skillDraft} agentDraft={agentDraft} categoryOptions={categories}
    onChange={change} onClose={close} onSubmit={submitAction} />
}
