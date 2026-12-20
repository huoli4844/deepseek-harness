/** 本体决策流程工具栏的证据链入口：点击打开当前轮次的真实证据链弹窗。 */

import { useCallback, useState } from 'react'
import { useLocaleText } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { OntologyFlow } from '../ontology-flow/model.ts'
import type { TrajectorySelector } from './model.ts'
import { EvidenceChainDialog } from './EvidenceChainDialog.tsx'

/** 证据链按钮属性。 */
export interface EvidenceChainButtonProps {
  readonly flows: readonly OntologyFlow[]
  readonly useTrajectory?: TrajectorySelector | undefined
}

/** 渲染证据链按钮与按需挂载的只读弹窗。 */
export function EvidenceChainButton({ flows, useTrajectory }: EvidenceChainButtonProps) {
  const t = useLocaleText()
  const [open, setOpen] = useState(false)
  const openDialog = useCallback(() => { setOpen(true) }, [])
  const closeDialog = useCallback(() => { setOpen(false) }, [])
  return <>
    <button type="button" aria-haspopup="dialog" aria-expanded={open} onClick={openDialog}>{t('evidence.button')}</button>
    {open ? <EvidenceChainDialog flows={flows} useTrajectory={useTrajectory} onClose={closeDialog} /> : null}
  </>
}
