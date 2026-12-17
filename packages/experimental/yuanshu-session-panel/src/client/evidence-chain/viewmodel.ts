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

const EXCLUDED_TOOL = new RegExp([
  '^(?:write|edit|apply_patch|glob|grep|yuanshu_todo_|yuanshu_workbench_navigate|yuanshu_drive_upload)',
  'yuanshu_business_record_(?:create|edit|delete)',
  'work_records_(?:open_|prepare_|save|submit|existing_|daily_report|weekly_report)',
].join('|'))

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

function resultSummary(call: RawEvidenceCall): string {
  if (call.running) return '正在检索…'
  if (call.isError) return clip(call.failure, 110)
  const parsed = parseResult(call.resultText)
  if (isRecord(parsed)) {
    const parts: string[] = []
    if (typeof parsed.total === 'number') parts.push(`共 ${String(parsed.total)} 项`)
    if (typeof parsed.matched === 'number') parts.push(`匹配 ${String(parsed.matched)} 项`)
    const listUnits: readonly (readonly [string, string])[] = [['items', '项'], ['rows', '行'], ['flows', '条流程'], ['nodes', '个节点']]
    for (const [key, unit] of listUnits) {
      const value = parsed[key]
      if (Array.isArray(value)) { parts.push(`${String(value.length)} ${unit}`); break }
    }
    if (parts.length > 0) return clip(parts.join(' · '), 100)
  }
  if (call.resultText.trim() === '') return '返回空结果'
  return clip(call.resultText, 96)
}

function collectFlowGuide(call: RawEvidenceCall, flows: readonly OntologyFlow[], ontologyItems: EvidenceItemView[],
  ontologySeen: Set<string>, sopItems: EvidenceItemView[], sopSeen: Set<string>): void {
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
      id: `sop:${adoptedTitle}`, title: adoptedTitle, subtitle: '当前轮次采用流程',
      summary: nodes === undefined ? '流程定义已读取' : `流程定义 · ${String(nodes)} 个节点`,
    })
  }
  if (data !== undefined) {
    const node = isRecord(data.node) ? data.node : undefined
    const nodeLabel = node === undefined ? '' : arg('label', node) || arg('key', node)
    if (nodeLabel !== '') {
      addItem(ontologyItems, ontologySeen, {
        id: `ontology:${nodeLabel}`, title: nodeLabel, subtitle: adoptedTitle === '' ? '流程节点' : `流程节点 · ${adoptedTitle}`,
        summary: '节点输入产出已核对',
      })
    }
    const nodes = Array.isArray(data.nodes) ? data.nodes : []
    for (const rawNode of nodes.slice(0, 8)) {
      if (!isRecord(rawNode)) continue
      const label = arg('label', rawNode) || arg('key', rawNode)
      if (label === '') continue
      addItem(ontologyItems, ontologySeen, {
        id: `ontology:${label}`, title: label, subtitle: adoptedTitle === '' ? '流程节点' : `流程节点 · ${adoptedTitle}`,
        summary: '流程定义节点',
      })
    }
  }
}

function categorizeCall(call: RawEvidenceCall, flows: readonly OntologyFlow[], ontologyItems: EvidenceItemView[],
  ontologySeen: Set<string>, sopItems: EvidenceItemView[], sopSeen: Set<string>,
  datasetItems: EvidenceItemView[], datasetSeen: Set<string>, candidateFiles: Set<string>): {
  readonly processStep: boolean
  readonly datasetRunning: boolean
  readonly flowRunning: boolean
} {
  if (call.name === 'read' || call.name === 'read_image') {
    const path = arg('file_path', call.args)
    if (path === '') return { processStep: false, datasetRunning: false, flowRunning: false }
    const info = resolveBusinessFile(path)
    if (info === undefined) {
      for (const candidate of routeCandidateFiles(call.resultText)) candidateFiles.add(candidate)
      return { processStep: false, datasetRunning: false, flowRunning: false }
    }
    if (info.kind === 'ontology') {
      if (call.running) return { processStep: false, datasetRunning: false, flowRunning: true }
      const summary = call.isError ? clip(call.failure, 80) : summarizeFileRead(call.resultText, info)
      addItem(ontologyItems, ontologySeen, {
        id: info.id, title: info.title, subtitle: '业务口径文档', summary,
      })
      return { processStep: false, datasetRunning: false, flowRunning: false }
    }
    candidateFiles.add(info.displayPath)
    if (call.running) return { processStep: false, datasetRunning: true, flowRunning: false }
    const summary = call.isError ? clip(call.failure, 80) : summarizeFileRead(call.resultText, info)
    addItem(datasetItems, datasetSeen, {
      id: info.id, title: info.title, subtitle: info.displayPath, summary,
    })
    return { processStep: false, datasetRunning: false, flowRunning: false }
  }
  if (call.name === 'bash') {
    let datasetTouched = false
    let ontologyTouched = false
    for (const file of commandBusinessFiles(arg('command', call.args))) {
      const info = resolveBusinessFile(file)
      if (info === undefined) continue
      if (info.kind === 'ontology') {
        ontologyTouched = true
        if (!call.running) {
          addItem(ontologyItems, ontologySeen, {
            id: info.id, title: info.title, subtitle: '业务口径文档',
            summary: call.isError ? clip(call.failure, 80) : `已通过命令读取${info.kindLabel}`,
          })
        }
      } else {
        datasetTouched = true
        candidateFiles.add(info.displayPath)
        if (!call.running) {
          addItem(datasetItems, datasetSeen, {
            id: info.id, title: info.title, subtitle: info.displayPath,
            summary: call.isError ? clip(call.failure, 80) : `已通过命令读取${info.kindLabel}`,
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
    collectFlowGuide(call, flows, ontologyItems, ontologySeen, sopItems, sopSeen)
    return { processStep: false, datasetRunning: false, flowRunning: call.running }
  }
  if (call.name === 'yuanshu_business_data' || call.name.startsWith('yuanshu_api_') || call.name.startsWith('yuanshu_drive_')
    || call.name === 'web_search' || call.name === 'web_fetch') {
    const labels: Readonly<Record<string, string>> = {
      yuanshu_business_data: '企业业务数据', yuanshu_api_search: '接口目录检索', yuanshu_api_describe: '接口定义核对',
      yuanshu_api_query: '业务接口查询', yuanshu_drive_list: '资料目录', yuanshu_drive_download: '资料文件',
      web_search: '网页检索', web_fetch: '网页读取',
    }
    const title = labels[call.name] ?? call.name
    const table = arg('table', call.args)
    const subtitle = table !== '' ? `表 ${table}` : arg('path', call.args) || arg('query', call.args) || arg('file_path', call.args) || '业务数据工具'
    const summary = resultSummary(call)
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
 * @returns 本体、SOP 流程、数据集三类的检索与采用摘要，以及分析与输出。
 */
export function buildEvidenceChain(snapshot: TrajectorySnapshotLike, flows: readonly OntologyFlow[]): EvidenceChainView {
  const turn = extractCurrentTurn(snapshot)
  if (!turn.hasTurn) {
    return { summary: '当前轮次暂无可追溯的业务证据记录。', categories: [], isEmpty: true, hasRunning: false }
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
    const result = categorizeCall(call, flows, ontologyItems, ontologySeen, sopItems, sopSeen, datasetItems, datasetSeen, candidateFiles)
    if (result.processStep) {
      processSteps += 1
      if (call.running) analysisRunning = true
    }
    if (result.datasetRunning) datasetRunning = true
    if (result.flowRunning) flowRunning = true
  }
  if (visibleCalls === 0) {
    return { summary: '当前轮次暂无可追溯的业务证据记录。', categories: [], isEmpty: true, hasRunning: false }
  }
  const matched = matchFlowNodeHits(flows, [{ key: 'current-turn', seq: 0, role: 'user', text: turn.turnText }] as readonly MentionMessage[])
  for (const hit of matched) {
    addItem(ontologyItems, ontologySeen, {
      id: `ontology:${hit.nodeName}`, title: hit.nodeName, subtitle: `命中流程 · ${hit.flowTitle}`,
      summary: '当前对话命中本体流程节点',
    })
    const existing = sopItems.find(item => item.title === hit.flowTitle)
    if (existing === undefined && !sopSeen.has(`sop:${hit.flowTitle}`)) {
      sopItems.push({
        id: `sop:${hit.flowTitle}`, title: hit.flowTitle, subtitle: `命中节点 · ${hit.nodeName}`,
        summary: '当前对话命中 SOP 流程',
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
    return { summary: '当前轮次暂无可追溯的业务证据记录。', categories: [], isEmpty: true, hasRunning: false }
  }
  const category = (
    id: EvidenceCategoryView['id'], label: string, glyph: string, unit: string,
    candidateCount: number, adopted: readonly EvidenceItemView[], running: boolean, emptyText: string,
  ): EvidenceCategoryView => ({
    id, label, glyph, unit, candidateCount, adoptedCount: adopted.length, adopted,
    status: running ? 'running' : 'done', statusLabel: running ? '正在检索…' : '已检索',
    emptyText: adopted.length === 0 ? (running ? '正在检索…' : emptyText) : '',
  })
  const categories: EvidenceCategoryView[] = [
    category('ontology', '本体数据', '本', '个', ontologyCandidates, ontologyItems, flowRunning, '本轮未采用本体节点'),
    category('sop', 'SOP 流程', '流', '条', sopCandidates, sopItems, flowRunning, '本轮未采用 SOP 流程'),
    category('dataset', '业务数据集', '数', '个文件', datasetCandidates, datasetItems, datasetRunning, '本轮未采用业务数据集'),
  ]
  const anyRunning = datasetRunning || flowRunning || analysisRunning || turn.outputRunning
  const analysis: EvidenceAnalysisView = {
    status: anyRunning ? 'running' : 'done',
    statusLabel: anyRunning ? '分析中…' : '已完成',
    title: '业务证据综合分析',
    summary: `综合采用 ${String(ontologyItems.length)} 个本体节点、${String(sopItems.length)} 条 SOP 流程、${String(datasetItems.length)} 个业务数据集形成回答依据`,
    points: [
      ontologyItems.length > 0 ? `本体：${clip(ontologyItems.map(item => item.title).join('、'), 80)}` : '本体：本轮未采用',
      sopItems.length > 0 ? `SOP：${clip(sopItems.map(item => item.title).join('、'), 80)}` : 'SOP：本轮未采用',
      datasetItems.length > 0 ? `数据集：${clip(datasetItems.map(item => item.title).join('、'), 80)}` : '数据集：本轮未采用',
    ],
  }
  const output: EvidenceOutputView | undefined = turn.outputText.trim() === '' ? undefined : {
    status: turn.outputRunning ? 'running' : 'done',
    statusLabel: turn.outputRunning ? '生成中…' : '已完成',
    title: '助手回复',
    summary: clip(turn.outputText, 150),
    body: clip(turn.outputText, 600),
  }
  const parts = [
    `本体 ${String(ontologyItems.length)}`,
    `SOP 流程 ${String(sopItems.length)}`,
    `业务数据集 ${String(datasetItems.length)}`,
  ]
  if (output !== undefined) parts.push('输出 1')
  const hasRunning = categories.some(item => item.status === 'running') || analysis.status === 'running'
    || output?.status === 'running'
  return {
    summary: `采用：${parts.join(' · ')}`,
    categories, analysis,
    ...(output === undefined ? {} : { output }),
    isEmpty: false, hasRunning,
  }
}
