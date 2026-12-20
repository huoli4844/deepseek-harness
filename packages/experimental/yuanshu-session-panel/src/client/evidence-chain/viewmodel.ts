/** 业务证据链视图模型：把真实会话轨迹归纳为本体、SOP 流程、数据集与采用项，不展示技术调用流水。 */

import type { OntologyFlow } from '../ontology-flow/model.ts'
import type { MentionMessage } from '../ontology-flow/mentions.ts'
import { matchFlowNodeHits } from '../ontology/turn-hits.ts'
import type {
  EvidenceAnalysisView, EvidenceCategoryView, EvidenceChainView, EvidenceItemView, EvidenceOutputView,
  RawEvidenceCall, TrajectorySnapshotLike,
} from './model.ts'
import { extractCurrentTurn } from './source.ts'
import { commandBusinessFiles } from './command-source.ts'
import { resolveBusinessFile, routeCandidateFiles, summarizeFileRead } from './business-map.ts'
import { defaultSessionPanelText, type SessionPanelKey, type SessionPanelText } from '../locales.ts'

const EXCLUDED_TOOL = new RegExp([
  '^(?:write|edit|apply_patch|glob|grep|yuanshu_todo_|yuanshu_workbench_navigate|yuanshu_drive_upload)',
  'yuanshu_business_record_(?:create|edit|delete)',
  'work_records_(?:open_|prepare_|save|submit|existing_|daily_report|weekly_report)',
].join('|'))

const TOOL_TITLE_KEYS: Readonly<Record<string, SessionPanelKey>> = {
  yuanshu_business_data: 'evidence.tool.name.businessData',
  yuanshu_api_search: 'evidence.tool.name.apiSearch',
  yuanshu_api_describe: 'evidence.tool.name.apiDescribe',
  yuanshu_api_query: 'evidence.tool.name.apiQuery',
  yuanshu_drive_list: 'evidence.tool.name.driveList',
  yuanshu_drive_download: 'evidence.tool.name.driveDownload',
  web_search: 'evidence.tool.name.webSearch',
  web_fetch: 'evidence.tool.name.webFetch',
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function arg(name: string, args: Readonly<Record<string, unknown>>): string {
  const value = args[name]
  if (typeof value === 'string') return value.trim()
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  return ''
}

function clip(value: string, max: number): string {
  const compact = value.replace(/\s+/gu, ' ').trim()
  return compact.length > max ? `${compact.slice(0, Math.max(0, max - 1))}…` : compact
}

function parseResult(text: string): unknown {
  const trimmed = text.trim()
  if (trimmed === '' || (!trimmed.startsWith('{') && !trimmed.startsWith('['))) return undefined
  try { return JSON.parse(trimmed) as unknown } catch { return undefined }
}

function flowName(flows: readonly OntologyFlow[], key: string): string {
  if (key === '') return ''
  return flows.find(flow => flow.focusKey === key || flow.title === key || flow.title.includes(key))?.title ?? key
}

function addItem(list: EvidenceItemView[], seen: Set<string>, item: EvidenceItemView): void {
  if (seen.has(item.id)) return
  seen.add(item.id)
  list.push(item)
}

function resultSummary(call: RawEvidenceCall, t: SessionPanelText): string {
  if (call.running) return t('evidence.summary.running')
  if (call.isError) return clip(call.failure, 110)
  const parsed = parseResult(call.resultText)
  if (isRecord(parsed)) {
    const parts: string[] = []
    if (typeof parsed.total === 'number') parts.push(t('evidence.summary.total', { count: String(parsed.total) }))
    if (typeof parsed.matched === 'number') parts.push(t('evidence.summary.matched', { count: String(parsed.matched) }))
    const listUnits: readonly (readonly [string, SessionPanelKey])[] = [
      ['items', 'evidence.unit.item'], ['rows', 'evidence.unit.row'],
      ['flows', 'evidence.unit.flow'], ['nodes', 'evidence.unit.node'],
    ]
    for (const [key, unitKey] of listUnits) {
      const value = parsed[key]
      if (Array.isArray(value)) { parts.push(`${String(value.length)} ${t(unitKey)}`); break }
    }
    if (parts.length > 0) return clip(parts.join(' · '), 100)
  }
  if (call.resultText.trim() === '') return t('evidence.summary.emptyResult')
  return clip(call.resultText, 96)
}

function collectFlowGuide(call: RawEvidenceCall, flows: readonly OntologyFlow[], ontologyItems: EvidenceItemView[],
  ontologySeen: Set<string>, sopItems: EvidenceItemView[], sopSeen: Set<string>, t: SessionPanelText): void {
  if (call.running) return
  if (call.isError) return
  const parsed = parseResult(call.resultText)
  const data = isRecord(parsed) ? parsed : undefined
  const flowKey = (data === undefined ? '' : arg('flowKey', data) || arg('flow_key', data)) || arg('flow_key', call.args)
  const title = data === undefined ? '' : arg('title', data)
  const adoptedTitle = title || flowName(flows, flowKey)
  if (adoptedTitle !== '') {
    const nodes = data !== undefined && Array.isArray(data.nodes) ? data.nodes.length : undefined
    addItem(sopItems, sopSeen, {
      id: `sop:${adoptedTitle}`, title: adoptedTitle, subtitle: t('evidence.sop.currentTurnFlow'),
      summary: nodes === undefined
        ? t('evidence.sop.flowDefinition')
        : t('evidence.sop.flowDefinitionNodes', { nodes: String(nodes) }),
    })
  }
  if (data !== undefined) {
    const node = isRecord(data.node) ? data.node : undefined
    const nodeLabel = node === undefined ? '' : arg('label', node) || arg('key', node)
    if (nodeLabel !== '') {
      addItem(ontologyItems, ontologySeen, {
        id: `ontology:${nodeLabel}`, title: nodeLabel,
        subtitle: adoptedTitle === '' ? t('evidence.sop.flowNode') : t('evidence.sop.flowNodeWithFlow', { flow: adoptedTitle }),
        summary: t('evidence.sop.nodeIoChecked'),
      })
    }
    const nodes = Array.isArray(data.nodes) ? data.nodes : []
    for (const rawNode of nodes.slice(0, 8)) {
      if (!isRecord(rawNode)) continue
      const label = arg('label', rawNode) || arg('key', rawNode)
      if (label === '') continue
      addItem(ontologyItems, ontologySeen, {
        id: `ontology:${label}`, title: label,
        subtitle: adoptedTitle === '' ? t('evidence.sop.flowNode') : t('evidence.sop.flowNodeWithFlow', { flow: adoptedTitle }),
        summary: t('evidence.sop.flowDefinitionNode'),
      })
    }
  }
}

function categorizeCall(call: RawEvidenceCall, flows: readonly OntologyFlow[], ontologyItems: EvidenceItemView[],
  ontologySeen: Set<string>, sopItems: EvidenceItemView[], sopSeen: Set<string>,
  datasetItems: EvidenceItemView[], datasetSeen: Set<string>, candidateFiles: Set<string>, t: SessionPanelText): {
  readonly processStep: boolean
  readonly datasetRunning: boolean
  readonly flowRunning: boolean
} {
  if (call.name === 'read' || call.name === 'read_image') {
    const path = arg('file_path', call.args)
    if (path === '') return { processStep: false, datasetRunning: false, flowRunning: false }
    const info = resolveBusinessFile(path, t)
    if (info === undefined) {
      for (const candidate of routeCandidateFiles(call.resultText)) candidateFiles.add(candidate)
      return { processStep: false, datasetRunning: false, flowRunning: false }
    }
    if (info.kind === 'ontology') {
      if (call.running) return { processStep: false, datasetRunning: false, flowRunning: true }
      const summary = call.isError ? clip(call.failure, 80) : summarizeFileRead(call.resultText, info, t)
      addItem(ontologyItems, ontologySeen, {
        id: info.id, title: info.title, subtitle: t('evidence.tool.businessRuleDoc'), summary,
      })
      return { processStep: false, datasetRunning: false, flowRunning: false }
    }
    candidateFiles.add(info.displayPath)
    if (call.running) return { processStep: false, datasetRunning: true, flowRunning: false }
    const summary = call.isError ? clip(call.failure, 80) : summarizeFileRead(call.resultText, info, t)
    addItem(datasetItems, datasetSeen, {
      id: info.id, title: info.title, subtitle: info.displayPath, summary,
    })
    return { processStep: false, datasetRunning: false, flowRunning: false }
  }
  if (call.name === 'bash') {
    let datasetTouched = false
    let ontologyTouched = false
    for (const file of commandBusinessFiles(arg('command', call.args))) {
      const info = resolveBusinessFile(file, t)
      if (info === undefined) continue
      if (info.kind === 'ontology') {
        ontologyTouched = true
        if (!call.running) {
          addItem(ontologyItems, ontologySeen, {
            id: info.id, title: info.title, subtitle: t('evidence.tool.businessRuleDoc'),
            summary: call.isError
              ? clip(call.failure, 80)
              : t('evidence.summary.commandRead', { kindLabel: info.kindLabel }),
          })
        }
      } else {
        datasetTouched = true
        candidateFiles.add(info.displayPath)
        if (!call.running) {
          addItem(datasetItems, datasetSeen, {
            id: info.id, title: info.title, subtitle: info.displayPath,
            summary: call.isError
              ? clip(call.failure, 80)
              : t('evidence.summary.commandRead', { kindLabel: info.kindLabel }),
          })
        }
      }
    }
    if (!datasetTouched && !ontologyTouched) {
      return { processStep: true, datasetRunning: false, flowRunning: false }
    }
    return {
      processStep: false,
      datasetRunning: call.running && datasetTouched,
      flowRunning: call.running && ontologyTouched,
    }
  }
  if (call.name === 'yuanshu_flow_guide') {
    collectFlowGuide(call, flows, ontologyItems, ontologySeen, sopItems, sopSeen, t)
    return { processStep: false, datasetRunning: false, flowRunning: call.running }
  }
  if (call.name === 'yuanshu_business_data' || call.name.startsWith('yuanshu_api_') || call.name.startsWith('yuanshu_drive_')
    || call.name === 'web_search' || call.name === 'web_fetch') {
    const titleKey = TOOL_TITLE_KEYS[call.name]
    const title = titleKey === undefined ? call.name : t(titleKey)
    const table = arg('table', call.args)
    const subtitle = table !== ''
      ? t('evidence.tool.tableSubtitle', { table })
      : arg('path', call.args) || arg('query', call.args) || arg('file_path', call.args) || t('evidence.tool.businessDataFallback')
    const summary = resultSummary(call, t)
    addItem(datasetItems, datasetSeen, {
      id: call.id, title, subtitle: clip(subtitle, 48), summary,
    })
    return { processStep: false, datasetRunning: call.running, flowRunning: false }
  }
  return { processStep: true, datasetRunning: false, flowRunning: false }
}

/**
 * 将当前轮次的真实会话轨迹归纳为业务证据链视图。
 * @param snapshot - 当前会话真实轨迹快照。
 * @param flows - 已加载的真实本体流程定义，用于统计本体节点、SOP 流程与采用项。
 * @param t - 文案翻译函数；省略时使用中文默认文案。
 * @returns 本体、SOP 流程、数据集三类的检索与采用摘要，以及分析与输出。
 */
export function buildEvidenceChain(
  snapshot: TrajectorySnapshotLike, flows: readonly OntologyFlow[],
  t: SessionPanelText = defaultSessionPanelText,
): EvidenceChainView {
  const turn = extractCurrentTurn(snapshot, t)
  if (!turn.hasTurn) {
    return { summary: t('evidence.chain.emptySummary'), categories: [], isEmpty: true, hasRunning: false }
  }
  const ontologyItems: EvidenceItemView[] = []
  const ontologySeen = new Set<string>()
  const sopItems: EvidenceItemView[] = []
  const sopSeen = new Set<string>()
  const datasetItems: EvidenceItemView[] = []
  const datasetSeen = new Set<string>()
  const candidateFiles = new Set<string>()
  let processSteps = 0
  let analysisRunning = false
  let datasetRunning = false
  let flowRunning = false
  let visibleCalls = 0
  const completedIds = new Set(turn.calls.filter(call => !call.running).map(call => call.id))
  for (const call of turn.calls) {
    if (EXCLUDED_TOOL.test(call.name)) continue
    if (call.running && completedIds.has(call.id)) continue
    visibleCalls += 1
    const result = categorizeCall(call, flows, ontologyItems, ontologySeen, sopItems, sopSeen,
      datasetItems, datasetSeen, candidateFiles, t)
    if (result.processStep) {
      processSteps += 1
      if (call.running) analysisRunning = true
    }
    if (result.datasetRunning) datasetRunning = true
    if (result.flowRunning) flowRunning = true
  }
  if (visibleCalls === 0) {
    return { summary: t('evidence.chain.emptySummary'), categories: [], isEmpty: true, hasRunning: false }
  }
  const matched = matchFlowNodeHits(flows, [{ key: 'current-turn', seq: 0, role: 'user', text: turn.turnText }] as readonly MentionMessage[])
  for (const hit of matched) {
    addItem(ontologyItems, ontologySeen, {
      id: `ontology:${hit.nodeName}`, title: hit.nodeName,
      subtitle: t('evidence.hit.flowSubtitle', { flow: hit.flowTitle }),
      summary: t('evidence.hit.ontologySummary'),
    })
    const existing = sopItems.find(item => item.title === hit.flowTitle)
    if (existing === undefined && !sopSeen.has(`sop:${hit.flowTitle}`)) {
      sopItems.push({
        id: `sop:${hit.flowTitle}`, title: hit.flowTitle,
        subtitle: t('evidence.hit.nodeSubtitle', { node: hit.nodeName }),
        summary: t('evidence.hit.sopSummary'),
      })
      sopSeen.add(`sop:${hit.flowTitle}`)
    }
  }
  const flowNodeNames = new Set<string>()
  for (const flow of flows) for (const node of flow.nodes) if (node.name.trim() !== '') flowNodeNames.add(node.name)
  const ontologyCandidates = Math.max(flowNodeNames.size, ontologyItems.length)
  const sopCandidates = Math.max(flows.length, sopItems.length)
  const datasetCandidates = Math.max(candidateFiles.size, datasetItems.length)
  const hasBusiness = ontologyItems.length > 0 || sopItems.length > 0 || datasetItems.length > 0 || processSteps > 0
    || datasetRunning || flowRunning || analysisRunning
  if (!hasBusiness) {
    return { summary: t('evidence.chain.emptySummary'), categories: [], isEmpty: true, hasRunning: false }
  }
  const category = (
    id: EvidenceCategoryView['id'], labelKey: SessionPanelKey, glyphKey: SessionPanelKey, unitKey: SessionPanelKey,
    candidateCount: number, adopted: readonly EvidenceItemView[], running: boolean, emptyKey: SessionPanelKey,
  ): EvidenceCategoryView => ({
    id, label: t(labelKey), glyph: t(glyphKey), unit: t(unitKey), candidateCount, adoptedCount: adopted.length, adopted,
    status: running ? 'running' : 'done',
    statusLabel: running ? t('evidence.status.retrieving') : t('evidence.status.retrieved'),
    emptyText: adopted.length === 0 ? (running ? t('evidence.status.retrieving') : t(emptyKey)) : '',
  })
  const categories: EvidenceCategoryView[] = [
    category('ontology', 'evidence.category.ontology', 'evidence.category.glyph.ontology',
      'evidence.category.unit.ontology', ontologyCandidates, ontologyItems, flowRunning, 'evidence.category.empty.ontology'),
    category('sop', 'evidence.category.sop', 'evidence.category.glyph.sop',
      'evidence.category.unit.sop', sopCandidates, sopItems, flowRunning, 'evidence.category.empty.sop'),
    category('dataset', 'evidence.category.dataset', 'evidence.category.glyph.dataset',
      'evidence.category.unit.dataset', datasetCandidates, datasetItems, datasetRunning, 'evidence.category.empty.dataset'),
  ]
  const anyRunning = datasetRunning || flowRunning || analysisRunning || turn.outputRunning
  const separator = t('evidence.list.separator')
  const analysis: EvidenceAnalysisView = {
    status: anyRunning ? 'running' : 'done',
    statusLabel: anyRunning ? t('evidence.status.analyzing') : t('evidence.status.completed'),
    title: t('evidence.analysis.title'),
    summary: t('evidence.analysis.summary', {
      ontology: String(ontologyItems.length), sop: String(sopItems.length), dataset: String(datasetItems.length),
    }),
    points: [
      ontologyItems.length > 0
        ? t('evidence.analysis.point.ontology', { items: clip(ontologyItems.map(item => item.title).join(separator), 80) })
        : t('evidence.analysis.point.ontologyNone'),
      sopItems.length > 0
        ? t('evidence.analysis.point.sop', { items: clip(sopItems.map(item => item.title).join(separator), 80) })
        : t('evidence.analysis.point.sopNone'),
      datasetItems.length > 0
        ? t('evidence.analysis.point.dataset', { items: clip(datasetItems.map(item => item.title).join(separator), 80) })
        : t('evidence.analysis.point.datasetNone'),
    ],
  }
  const output: EvidenceOutputView | undefined = turn.outputText.trim() === '' ? undefined : {
    status: turn.outputRunning ? 'running' : 'done',
    statusLabel: turn.outputRunning ? t('evidence.status.generating') : t('evidence.status.completed'),
    title: t('evidence.output.title'),
    summary: clip(turn.outputText, 150),
    body: clip(turn.outputText, 600),
  }
  const parts = [
    t('evidence.summary.part.ontology', { count: String(ontologyItems.length) }),
    t('evidence.summary.part.sop', { count: String(sopItems.length) }),
    t('evidence.summary.part.dataset', { count: String(datasetItems.length) }),
  ]
  if (output !== undefined) parts.push(t('evidence.summary.part.output'))
  const hasRunning = categories.some(item => item.status === 'running') || analysis.status === 'running'
    || output?.status === 'running'
  return {
    summary: t('evidence.summary.adopted', { parts: parts.join(' · ') }),
    categories, analysis,
    ...(output === undefined ? {} : { output }),
    isEmpty: false, hasRunning,
  }
}
