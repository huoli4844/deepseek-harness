/** 会话轨迹桥：把当前会话的轨迹压成节点，经 BroadcastChannel 推给航宇内页；只读，不写回会话。 */
import { createElement, useEffect, useRef } from 'react'
import { useLocaleText } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { defaultHangyuText, type HangyuText } from './locales.ts'

/** 轨迹快照的只读投影；用结构化类型避免额外依赖宿主轨迹包。 */
interface TrajectorySnapshotLike {
  readonly eventNodes: readonly unknown[]
  readonly runningCalls: readonly unknown[]
}

type UseTrajectory = <T>(selector: (snapshot: TrajectorySnapshotLike | null) => T) => T

/** 内页订阅的通道名；内页加载后发 hello，桥回补最近一帧。 */
const CHANNEL = 'yuanshu-hangyu-trajectory'
const HELLO = 'yuanshu-hangyu-trajectory-hello'
const MAX_NODES = 200

type Block = { readonly type?: string; readonly kind?: string; readonly text?: string }
type DataRecord = Record<string, unknown>

function recordOf(value: unknown): DataRecord | undefined {
  return value && typeof value === 'object' ? value as DataRecord : undefined
}

function listOf(value: unknown): readonly unknown[] {
  return Array.isArray(value) ? value : []
}

function textOf(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback
}

export interface TrajectoryItem {
  readonly id: string
  readonly kind: 'input' | 'conclusion' | 'tool' | 'subagent' | 'step'
  readonly title: string
  readonly subtitle: string
  readonly meta: string
  readonly status: 'done' | 'calling' | 'error'
  readonly parentId: string | null
  readonly parentIds?: readonly string[] | undefined
  readonly at: number
  readonly detail: readonly { readonly label: string; readonly value: string }[]
}

export interface TrajectoryPayload {
  readonly type: 'hangyu-trajectory'
  readonly items: readonly TrajectoryItem[]
  readonly running: number
  readonly at: number
}

/** 取出文本块内容；非文本块忽略。 */
export function blocksText(blocks: unknown): string {
  if (!Array.isArray(blocks)) return ''
  const parts: string[] = []
  for (const raw of blocks) {
    const block = recordOf(raw) as Block | undefined
    if (block && (block.type === 'text' || block.kind === 'text') && typeof block.text === 'string') parts.push(block.text)
  }
  return parts.join(' ').trim()
}

/** 从工具参数里取一个最有辨识度的字段作为摘要。 */
export function argumentSummary(raw: unknown): string {
  if (typeof raw !== 'string' || raw === '' || raw.length > 400_000) return ''
  let args: Record<string, unknown>
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return ''
    args = parsed as Record<string, unknown>
  } catch {
    return ''
  }
  const order = ['query', 'path', 'file_path', 'pattern', 'command', 'url', 'name', 'description', 'target', 'subject', 'input']
  for (const key of order) {
    const value = args[key]
    if (typeof value === 'string' && value.trim()) return clip(value.trim(), 90)
  }
  return ''
}

export function clip(value: string, max: number): string {
  return value.length > max ? value.slice(0, max - 1) + '…' : value
}

const DELEGATE = new Set(['subagent', 'subagent_fork', 'send_message', 'wait_agent', 'list_agents', 'team_task_create'])

/**
 * 把轨迹节点与进行中的调用压成有父子关系的节点；子调用按实际分叉展开。
 * @param nodes - 会话轨迹节点。
 * @param running - 进行中的调用。
 * @param t - 文案翻译函数；默认中文。
 * @returns 投影后的节点列表与进行中调用数。
 */
export function projectTrajectory(
  nodes: readonly unknown[], running: readonly unknown[], t: HangyuText = defaultHangyuText,
): { items: TrajectoryItem[]; runningCount: number } {
  const items: TrajectoryItem[] = []
  const callIds = new Map<string, string>()
  let lastNode: string | null = null
  let currentStep: string | null = null
  const stepTools = new Map<string, string[]>()
  let seq = 0

  const push = (item: Omit<TrajectoryItem, 'id' | 'parentId'> & { id: string; parentId: string | null; parentIds?: readonly string[] | undefined }): string => {
    items.push(item)
    const parents = item.parentIds && item.parentIds.length
      ? item.parentIds
      : (item.parentId ? [item.parentId] : [])
    for (const parent of parents) {
      if (parent && parent !== item.id) {
        const bucket = stepTools.get(parent) ?? []
        bucket.push(item.id)
        stepTools.set(parent, bucket)
      }
    }
    return item.id
  }

  const timeOf = (value: unknown): number => (typeof value === 'number' && Number.isFinite(value) ? value : Date.now())

  const walkChildren = (children: readonly unknown[], parentId: string, depth: number): void => {
    if (!Array.isArray(children) || depth > 8) return
    for (const child of children) {
      if (!child || typeof child !== 'object') continue
      const call = recordOf(child)
      if (!call) continue
      const callId = textOf(call.callId)
      const id = `c-${seq += 1}`
      if (callId) callIds.set(callId, id)
      const name = textOf(call.name, 'tool')
      const isChild = DELEGATE.has(name)
      const failed = call.kind === 'tool-result' && call.isError === true
      const pending = call.kind !== 'tool-result'
      const nestedCall = recordOf(call.call)
      const argsRaw = call.kind === 'tool-result' ? nestedCall?.argsRaw : call.argsRaw
      const resultText = call.kind === 'tool-result' ? blocksText(call.content) : ''
      const childId = push({
        id, kind: isChild ? 'subagent' : 'tool',
        title: name,
        subtitle: argumentSummary(argsRaw) || (isChild ? t('trajectory.subagentCall') : t('trajectory.toolCall')),
        meta: pending ? t('trajectory.calling') : failed ? t('trajectory.failed') : t('trajectory.done'),
        status: pending ? 'calling' : failed ? 'error' : 'done',
        parentId, at: timeOf(call.time),
        detail: [
          { label: t('trajectory.field.tool'), value: name },
          { label: t('trajectory.field.arguments'), value: clip(textOf(argsRaw, t('trajectory.notProvided')), 200) },
          { label: t('trajectory.field.result'), value: pending ? t('trajectory.awaitingResult') : failed ? t('trajectory.callFailed') : clip(resultText || t('trajectory.returned'), 160) },
          { label: t('trajectory.field.branches'), value: t('trajectory.followUps', { count: listOf(call.subCalls).length }) },
        ],
      })
      walkChildren(listOf(call.subCalls), childId, depth + 1)
    }
  }

  for (const raw of Array.isArray(nodes) ? nodes : []) {
    if (!raw || typeof raw !== 'object') continue
    const node = recordOf(raw)
    if (!node) continue
    if (node.kind === 'user' || node.kind === 'steering') {
      const text = blocksText(node.content)
      const id = `c-${seq += 1}`
      push({
        id, kind: 'input', title: node.kind === 'steering' ? t('trajectory.steering') : t('trajectory.userMessage'),
        subtitle: clip(text, 120) || t('trajectory.noText'),
        meta: node.kind === 'steering' ? t('trajectory.steeringMeta') : t('trajectory.turnInput'),
        status: 'done', parentId: lastNode, at: timeOf(node.time),
        detail: [{ label: t('trajectory.field.role'), value: t('trajectory.role.user') }, { label: t('trajectory.field.content'), value: clip(text, 400) }],
      })
      lastNode = id
      currentStep = null
      continue
    }
    if (node.kind === 'assistant') {
      const text = blocksText(node.blocks)
      const calls = listOf(node.blocks).flatMap((block) => {
        const value = recordOf(block)
        return value?.kind === 'tool-call' ? [textOf(value.name, 'tool')] : []
      })
      if (!text && !calls.length) continue
      const id = `c-${seq += 1}`
      const stepLabel = typeof node.turn === 'number' && typeof node.step === 'number'
        ? t('trajectory.stepLabel', { turn: node.turn, step: node.step }) : ''
      if (text) {
        const tools = currentStep ? (stepTools.get(currentStep) ?? []) : []
        push({
          id, kind: 'conclusion', title: node.interrupted ? t('trajectory.conclusionInterrupted') : t('trajectory.conclusion'),
          subtitle: clip(text, 120), meta: node.interrupted ? t('trajectory.turnInterrupted') : (stepLabel || t('trajectory.assistantOutput')),
          status: 'done', parentId: lastNode, parentIds: tools.length ? tools : undefined, at: timeOf(node.time),
          detail: [{ label: t('trajectory.field.role'), value: t('trajectory.role.assistant') }, { label: t('trajectory.field.content'), value: clip(text, 500) }],
        })
        lastNode = id
        currentStep = id
      } else {
        push({
          id, kind: 'step', title: t('trajectory.toolOrchestration'),
          subtitle: calls.length ? calls.join(' · ') : t('trajectory.dispatchCalls'),
          meta: stepLabel || t('trajectory.dispatchCalls'),
          status: 'done', parentId: lastNode, at: timeOf(node.time),
          detail: [
            { label: t('trajectory.field.role'), value: t('trajectory.role.assistant') },
            { label: t('trajectory.field.calls'), value: calls.join(t('trajectory.callSeparator')) || t('trajectory.noToolName') },
            { label: t('trajectory.field.note'), value: t('trajectory.parallelNote') },
          ],
        })
        lastNode = id
        currentStep = id
      }
      continue
    }
    if (node.kind === 'tool-result') {
      const id = `c-${seq += 1}`
      const callId = textOf(node.callId)
      if (callId) callIds.set(callId, id)
      const parentCallId = textOf(node.parentCallId)
      const nestedCall = recordOf(node.call)
      const parentCall = parentCallId ? callIds.get(parentCallId) ?? currentStep ?? lastNode : (currentStep ?? lastNode)
      const name = textOf(node.name || nestedCall?.name, 'tool')
      const isDelegate = DELEGATE.has(name)
      const resultText = blocksText(node.content)
      const childId = push({
        id, kind: isDelegate ? 'subagent' : 'tool', title: name,
        subtitle: argumentSummary(nestedCall?.argsRaw) || (isDelegate ? t('trajectory.subagentCall') : t('trajectory.toolCall')),
        meta: node.isError ? t('trajectory.failed') : t('trajectory.done'),
        status: node.isError ? 'error' : 'done', parentId: parentCall, at: timeOf(node.time),
        detail: [
          { label: t('trajectory.field.tool'), value: name },
          { label: t('trajectory.field.arguments'), value: clip(textOf(nestedCall?.argsRaw, t('trajectory.notProvided')), 200) },
          { label: t('trajectory.field.result'), value: node.isError ? t('trajectory.callFailed') : clip(resultText || t('trajectory.returned'), 160) },
          { label: t('trajectory.field.duration'), value: typeof node.callTime === 'number' && typeof node.time === 'number'
            ? t('trajectory.seconds', { seconds: Math.max(0, Math.round((node.time - node.callTime) / 100) / 10) })
            : t('trajectory.unknown') },
          { label: t('trajectory.field.branches'), value: t('trajectory.followUps', { count: listOf(node.subCalls).length }) },
        ],
      })
      walkChildren(listOf(node.subCalls), childId, 1)
    }
  }

  let runningCount = 0
  const walkRunning = (calls: readonly unknown[], parentFallback: string | null, depth: number): void => {

    if (!Array.isArray(calls) || depth > 8) return
    for (const raw of calls) {
      if (!raw || typeof raw !== 'object') continue
      const call = recordOf(raw)
      if (!call) continue
      const callId = textOf(call.callId)
      const id = `c-${seq += 1}`
      if (callId) callIds.set(callId, id)
      const name = textOf(call.name, 'tool')
      const isDelegate = DELEGATE.has(name)
      const failed = call.isError === true
      const parentCallId = textOf(call.parentCallId)
      const parent = parentCallId ? callIds.get(parentCallId) ?? parentFallback : (currentStep ?? parentFallback)
      push({
        id, kind: isDelegate ? 'subagent' : 'tool', title: name,
        subtitle: argumentSummary(call.argsRaw) || (isDelegate ? t('trajectory.subagentCall') : t('trajectory.toolCall')),
        meta: t('trajectory.calling'), status: failed ? 'error' : 'calling', parentId: parent, at: timeOf(call.time),
        detail: [
          { label: t('trajectory.field.tool'), value: name },
          { label: t('trajectory.field.arguments'), value: clip(textOf(call.argsRaw, t('trajectory.notProvided')), 200) },
          { label: t('trajectory.field.result'), value: t('trajectory.awaitingResult') },
        ],
      })
      runningCount += 1
      walkRunning(listOf(call.subCalls), id, depth + 1)
    }
  }
  walkRunning(running, lastNode, 0)

  return { items: items.slice(-MAX_NODES), runningCount }
}

/** 常驻桥组件：订阅会话轨迹并在每次变化后广播，内页按需回补。 */
export function TrajectoryBridge(props: { readonly useTrajectory?: UseTrajectory }) {
  if (!props.useTrajectory) return null
  return createElement(BridgeInner, { useTrajectory: props.useTrajectory })
}

function BridgeInner({ useTrajectory }: { readonly useTrajectory: UseTrajectory }) {
  const t = useLocaleText()
  const items = useTrajectory(snapshot => snapshot ? projectTrajectory(snapshot.eventNodes, snapshot.runningCalls, t).items : [])
  const running = useTrajectory(snapshot => snapshot ? snapshot.runningCalls.length : 0)
  const channel = useRef<BroadcastChannel | null>(null)
  const latest = useRef<TrajectoryPayload | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    if (typeof BroadcastChannel !== 'function') return
    const ch = new BroadcastChannel(CHANNEL)
    channel.current = ch
    const onMessage = (event: MessageEvent<unknown>) => {
      const data = recordOf(event.data)
      if (data?.type === HELLO && channel.current && latest.current) {
        channel.current.postMessage(latest.current)
      }
    }
    ch.addEventListener('message', onMessage)
    return () => {
      ch.removeEventListener('message', onMessage)
      ch.close()
      channel.current = null
    }
  }, [])

  useEffect(() => {
    latest.current = { type: 'hangyu-trajectory', items, running, at: Date.now() }
    if (timer.current) return
    timer.current = setTimeout(() => {
      timer.current = null
      if (channel.current && latest.current) channel.current.postMessage(latest.current)
    }, 200)
  }, [items, running])

  return null
}
