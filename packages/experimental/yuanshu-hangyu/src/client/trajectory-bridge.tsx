/** 会话轨迹桥：把当前会话的轨迹压成节点，经 BroadcastChannel 推给航宇内页；只读，不写回会话。 */
import { createElement, useEffect, useRef } from 'react'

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
    const parsed = JSON.parse(raw) as unknown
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

/** 把轨迹节点与进行中的调用压成有父子关系的节点；子调用按实际分叉展开。 */
export function projectTrajectory(
  nodes: readonly unknown[], running: readonly unknown[],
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
        subtitle: argumentSummary(argsRaw) || (isChild ? '子智能体调用' : '工具调用'),
        meta: pending ? '调用中' : failed ? '失败' : '完成',
        status: pending ? 'calling' : failed ? 'error' : 'done',
        parentId, at: timeOf(call.time),
        detail: [
          { label: '工具', value: name },
          { label: '参数', value: clip(textOf(argsRaw, '未提供'), 200) },
          { label: '结果', value: pending ? '等待返回' : failed ? '调用失败' : clip(resultText || '已返回', 160) },
          { label: '分叉', value: `${listOf(call.subCalls).length} 个后续调用` },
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
        id, kind: 'input', title: node.kind === 'steering' ? '中途插话' : '用户消息',
        subtitle: clip(text, 120) || '（无文本）',
        meta: node.kind === 'steering' ? '会话进行中插入' : '本轮输入',
        status: 'done', parentId: lastNode, at: timeOf(node.time),
        detail: [{ label: '角色', value: '用户' }, { label: '内容', value: clip(text, 400) }],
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
        ? `第 ${node.turn} 轮 · 第 ${node.step} 步` : ''
      if (text) {
        const tools = currentStep ? (stepTools.get(currentStep) ?? []) : []
        push({
          id, kind: 'conclusion', title: node.interrupted ? '助手结论（中断）' : '助手结论',
          subtitle: clip(text, 120), meta: node.interrupted ? '本轮中断' : (stepLabel || '助手输出'),
          status: 'done', parentId: lastNode, parentIds: tools.length ? tools : undefined, at: timeOf(node.time),
          detail: [{ label: '角色', value: '助手' }, { label: '内容', value: clip(text, 500) }],
        })
        lastNode = id
        currentStep = id
      } else {
        push({
          id, kind: 'step', title: '工具编排',
          subtitle: calls.length ? calls.join(' · ') : '下发工具调用',
          meta: stepLabel || '下发工具调用',
          status: 'done', parentId: lastNode, at: timeOf(node.time),
          detail: [{ label: '角色', value: '助手' }, { label: '调用', value: calls.join('、') || '未回传工具名' }, { label: '说明', value: '本步的多个调用从同一节点并行展开' }],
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
        subtitle: argumentSummary(nestedCall?.argsRaw) || (isDelegate ? '子智能体调用' : '工具调用'),
        meta: node.isError ? '失败' : '完成',
        status: node.isError ? 'error' : 'done', parentId: parentCall, at: timeOf(node.time),
        detail: [
          { label: '工具', value: name },
          { label: '参数', value: clip(textOf(nestedCall?.argsRaw, '未提供'), 200) },
          { label: '结果', value: node.isError ? '调用失败' : clip(resultText || '已返回', 160) },
          { label: '耗时', value: typeof node.callTime === 'number' && typeof node.time === 'number'
            ? `${Math.max(0, Math.round((node.time - node.callTime) / 100) / 10)} 秒` : '未知' },
          { label: '分叉', value: `${listOf(node.subCalls).length} 个后续调用` },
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
        subtitle: argumentSummary(call.argsRaw) || (isDelegate ? '子智能体调用' : '工具调用'),
        meta: '调用中', status: failed ? 'error' : 'calling', parentId: parent, at: timeOf(call.time),
        detail: [
          { label: '工具', value: name },
          { label: '参数', value: clip(textOf(call.argsRaw, '未提供'), 200) },
          { label: '结果', value: '等待返回' },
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
  const items = useTrajectory(snapshot => snapshot ? projectTrajectory(snapshot.eventNodes, snapshot.runningCalls).items : [])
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
