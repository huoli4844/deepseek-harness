/** 业务处置流程桥：把模型调用 hangyu_business_process 的结构化事件推给内页，并承接内页的异常交接/人工确认。 */
import { createElement, Fragment, useEffect, useRef } from 'react'
import { TrajectoryBridge } from './trajectory-bridge.tsx'

const PROCESS_CHANNEL = 'yuanshu-hangyu-process'
const PROCESS_HELLO = 'yuanshu-hangyu-process-hello'
const TOOL = 'hangyu_business_process'

interface SnapshotLike {
  readonly eventNodes: readonly unknown[]
  readonly runningCalls: readonly unknown[]
}

type UseTrajectory = <T>(selector: (snapshot: SnapshotLike | null) => T) => T

export interface ProcessEvent {
  readonly flow_id: string
  readonly event: string
  readonly node_id: string
  readonly parent_id: string | null
  readonly parent_ids: readonly string[]
  readonly title: string
  readonly detail: string
  readonly thought: string
  readonly lane: string
  readonly status: string
  readonly requires_confirmation: boolean
  readonly confirmation_prompt: string
  readonly options: readonly string[]
  readonly call_id: string
}

/** 输入框写入端口；只依赖 ComposerHandoff 需要的两个动作。 */
export interface ComposerActions {
  setDraft(text: string): void
  submit(): void
}

let pendingPrompt: string | null = null
let pendingConfirm: string | null = null

function parseEvent(raw: unknown, callId: string): ProcessEvent | null {
  if (typeof raw !== 'string' || raw.length > 200_000) return null
  let args: Record<string, unknown>
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return null
    args = parsed as Record<string, unknown>
  } catch {
    return null
  }
  const flow = typeof args.flow_id === 'string' ? args.flow_id : ''
  const event = typeof args.event === 'string' ? args.event : ''
  const node = typeof args.node_id === 'string' ? args.node_id : ''
  const title = typeof args.title === 'string' ? args.title : ''
  if (!flow || !event || !node || !title) return null
  if (!['start', 'task', 'decision', 'subflow', 'confirmation', 'conclusion', 'route', 'end'].includes(event)) return null
  return {
    flow_id: flow,
    event,
    node_id: node,
    parent_id: typeof args.parent_id === 'string' && args.parent_id ? args.parent_id : null,
    parent_ids: Array.isArray(args.parent_ids) ? args.parent_ids.filter((item): item is string => typeof item === 'string').slice(0, 8) : [],
    title,
    detail: typeof args.detail === 'string' ? args.detail : '',
    thought: typeof args.thought === 'string' ? args.thought : '',
    lane: typeof args.lane === 'string' ? args.lane : '',
    status: typeof args.status === 'string' ? args.status : 'done',
    requires_confirmation: args.requires_confirmation === true,
    confirmation_prompt: typeof args.confirmation_prompt === 'string' ? args.confirmation_prompt : '',
    options: Array.isArray(args.options) ? args.options.filter((item): item is string => typeof item === 'string').slice(0, 4) : [],
    call_id: callId,
  }
}

function recordOf(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === 'object' ? value as Record<string, unknown> : undefined
}

function listOf(value: unknown): readonly unknown[] {
  return Array.isArray(value) ? value : []
}

function stringOf(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

/** 从轨迹节点和运行中的调用里提取业务处置流程事件；其他工具一律忽略。 */
export function extractProcessEvents(nodes: readonly unknown[], running: readonly unknown[]): ProcessEvent[] {
  const events: ProcessEvent[] = []
  const seen = new Set<string>()
  const add = (raw: unknown, callId: string): void => {
    const event = parseEvent(raw, callId)
    if (!event) return
    const key = event.call_id || event.flow_id + '|' + event.node_id + '|' + event.event
    if (seen.has(key)) return
    seen.add(key)
    events.push(event)
  }
  const walk = (calls: readonly unknown[]): void => {
    for (const raw of calls) {
      const call = recordOf(raw)
      if (!call) continue
      const nestedCall = recordOf(call.call)
      const name = stringOf(call.name)
      if (name === TOOL) add(call.argsRaw ?? nestedCall?.argsRaw, stringOf(call.callId ?? nestedCall?.callId))
      walk(listOf(call.subCalls))
    }
  }
  for (const raw of nodes) {
    const node = recordOf(raw)
    if (!node) continue
    const call = recordOf(node.call)
    if (node.kind === 'tool-result' && stringOf(node.name || call?.name) === TOOL) {
      add(call?.argsRaw, stringOf(node.callId))
    }
    walk(listOf(node.subCalls))
  }
  walk(running)
  return events.slice(-200)
}

function ProcessBroadcaster({ useTrajectory }: { readonly useTrajectory: UseTrajectory }) {
  const events = useTrajectory(snapshot => snapshot ? extractProcessEvents(snapshot.eventNodes, snapshot.runningCalls) : [])
  const channel = useRef<BroadcastChannel | null>(null)
  const latest = useRef<{ type: string; events: ProcessEvent[]; at: number } | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const lastKey = useRef('')

  useEffect(() => {
    if (typeof BroadcastChannel !== 'function') return
    const ch = new BroadcastChannel(PROCESS_CHANNEL)
    channel.current = ch
    const onMessage = (event: MessageEvent<unknown>): void => {
      const data = recordOf(event.data)
      if (data?.type === PROCESS_HELLO && latest.current) ch.postMessage(latest.current)
    }
    ch.addEventListener('message', onMessage)
    return () => {
      ch.removeEventListener('message', onMessage)
      ch.close()
      channel.current = null
    }
  }, [])

  useEffect(() => {
    // 轨迹快照每次渲染都会产出新数组；内容没变就不再推给内页，避免整页反复重绘。
    const key = JSON.stringify(events)
    if (key === lastKey.current) return
    lastKey.current = key
    latest.current = { type: 'hangyu-process', events, at: Date.now() }
    if (timer.current) return
    timer.current = setTimeout(() => {
      timer.current = null
      if (channel.current && latest.current) channel.current.postMessage(latest.current)
    }, 160)
  }, [events])

  return null
}

/** 监听 iframe 的异常交接和人工确认；异常只预填输入框，确认才提交。 */
export function ComposerHandoff({ inputActions }: { readonly inputActions?: ComposerActions | undefined }) {
  const actions = useRef(inputActions)
  actions.current = inputActions

  const applyPrompt = (): void => {
    if (!pendingPrompt || !actions.current) return
    try {
      actions.current.setDraft(pendingPrompt)
      pendingPrompt = null
    } catch {
      /* 输入框尚未就绪时保留，下一次挂载再试。 */
    }
  }
  const applyConfirm = (): void => {
    if (!pendingConfirm || !actions.current) return
    const text = pendingConfirm
    pendingConfirm = null
    try {
      actions.current.setDraft(text)
      setTimeout(() => {
        try { actions.current?.submit() } catch { /* 发送失败时保留草稿。 */ }
      }, 30)
    } catch {
      pendingConfirm = text
    }
  }

  useEffect(() => {
    const whenFrame = (): HTMLIFrameElement | null =>
      document.querySelector<HTMLIFrameElement>('iframe[data-hangyu-brain], iframe[title="元枢智慧脑"]')
    const receive = (event: MessageEvent<unknown>): void => {
      if (event.origin !== window.location.origin) return
      const frame = whenFrame()
      if (!frame || event.source !== frame.contentWindow) return
      if (!event.data || typeof event.data !== 'object') return
      const data = event.data as Record<string, unknown>
      if (data.type === 'yuanshu-hangyu-anomaly-start' && typeof data.prompt === 'string' && data.prompt.trim()) {
        pendingPrompt = data.prompt
        applyPrompt()
      }
      if (data.type === 'yuanshu-hangyu-process-confirm' && typeof data.prompt === 'string' && data.prompt.trim()) {
        pendingConfirm = data.prompt
        applyConfirm()
      }
    }
    window.addEventListener('message', receive)
    return () => { window.removeEventListener('message', receive) }
  }, [])

  useEffect(() => {
    applyPrompt()
    applyConfirm()
  }, [inputActions])

  return null
}

/** composer dock 组合：轨迹、流程事件、异常交接共用一个常驻入口。 */
export function ProcessDock(props: { readonly useTrajectory?: UseTrajectory; readonly inputActions?: ComposerActions | undefined }) {
  if (!props.useTrajectory) return createElement(ComposerHandoff, { inputActions: props.inputActions })
  return createElement(Fragment, null,
    createElement(TrajectoryBridge, { useTrajectory: props.useTrajectory }),
    createElement(ProcessBroadcaster, { useTrajectory: props.useTrajectory }),
    createElement(ComposerHandoff, { inputActions: props.inputActions }),
  )
}
