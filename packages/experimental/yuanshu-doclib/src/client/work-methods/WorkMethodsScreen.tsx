/** 工作方法页：切换后台发布图谱与岗位静态链路；不读取网络或定义流程。 */
import { useCallback, useState } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { methodLabels, type WorkbenchT } from './labels.ts'
const methodText: WorkbenchT = (key, params) => Object.entries(params ?? {}).reduce<string>(
  (value, [name, item]) => value.replaceAll('{' + name + '}', String(item)), methodLabels[key])
import {
  ADMIN_TEMPLATE, DEV_TEMPLATE, FINANCE_TEMPLATE, MATERIALS_TEMPLATE,
  PROCUREMENT_TEMPLATE, QUALITY_TEMPLATE,
} from '../procurement-chain/procurement-chain-model.ts'
import type { FlowTemplate } from '../procurement-chain/procurement-chain-model.ts'
import { FlowChainView } from '../procurement-chain/ProcurementChain.tsx'
import { BusinessFlowScreen } from '../business-flow/BusinessFlowScreen.tsx'
import css from './work-methods.module.css'

/** 链路视图文案键与模板：键顺序即按钮顺序，satisfies 保证键面与模板合法。 */
const CHAIN_VIEWS = {
  procurement: { label: 'procurementChain.title', template: PROCUREMENT_TEMPLATE },
  quality: { label: 'qualityChain.title', template: QUALITY_TEMPLATE },
  admin: { label: 'adminChain.title', template: ADMIN_TEMPLATE },
  materials: { label: 'materialsChain.title', template: MATERIALS_TEMPLATE },
  finance: { label: 'financeChain.title', template: FINANCE_TEMPLATE },
  engineering: { label: 'devChain.title', template: DEV_TEMPLATE },
} as const satisfies Record<string, {
  readonly label: Parameters<WorkbenchT>[0]
  readonly template: FlowTemplate
}>

type ChainView = keyof typeof CHAIN_VIEWS

/** 先选择业务链路，再切换该链路的静态内容或后台图谱。 */
export function WorkMethodsScreen({ t = methodText }: { readonly t?: WorkbenchT } = {}) {
  const [view, setView] = useState<ChainView>('procurement')
  const [mode, setMode] = useState<'graph' | 'static'>('static')
  const showGraph = useCallback(() => { setMode('graph') }, [])
  const showStatic = useCallback(() => { setMode('static') }, [])
  const chooseChain = useCallback((event: React.MouseEvent<HTMLButtonElement>) => {
    const name = event.currentTarget.name
    if (Object.hasOwn(CHAIN_VIEWS, name)) { setView(name as ChainView); setMode('static') }
  }, [])
  return <div className={css.screen}>
    <div className={css.toolbar}>
      <div className={css.chainSwitcher} role="group" aria-label={t('nav.workMethods')}>
        {(Object.keys(CHAIN_VIEWS) as readonly ChainView[]).map(name => (
          <Button key={name} name={name} size="sm" variant={view === name ? 'outline' : 'toolbar'} aria-pressed={view === name}
            onClick={chooseChain}>{t(CHAIN_VIEWS[name].label)}</Button>
        ))}
      </div>
      <div className={css.modeSwitcher} role="group" aria-label="工作方法展示方式">
        <Button size="sm" variant={mode === 'static' ? 'outline' : 'toolbar'} aria-pressed={mode === 'static'}
          onClick={showStatic}>静态业务链路</Button>
        <Button size="sm" variant={mode === 'graph' ? 'outline' : 'toolbar'} aria-pressed={mode === 'graph'}
          onClick={showGraph}>业务流程图谱</Button>
      </div>
    </div>
    <div className={css.content}>
      {mode === 'graph' ? <BusinessFlowScreen key={view} flowKey={view} /> : <FlowChainView template={CHAIN_VIEWS[view].template} t={t} />}
    </div>
  </div>
}
