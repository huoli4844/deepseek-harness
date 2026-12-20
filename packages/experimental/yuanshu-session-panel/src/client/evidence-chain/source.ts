/** 真实会话轨迹提取：只读取当前轮次的工具调用、结果与助手输出，不访问网络或修改会话。 */

import type { RawEvidenceCall, RawEvidenceTurn, TrajectorySnapshotLike } from './model.ts'
import { defaultSessionPanelText, type SessionPanelText } from '../locales.ts'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function stringField(record: Readonly<Record<string, unknown>>, key: string): string {
  const value = record[key]
  return typeof value === 'string' ? value.trim() : ''
}

function blockText(value: unknown): string {
  if (typeof value === 'string') return value
  if (!Array.isArray(value)) return ''
  const parts: string[] = []
  for (const raw of value) {
    if (!isRecord(raw)) continue
    const type = stringField(raw, 'type') || stringField(raw, 'kind')
    if ((type === 'text' || type === 'output_text') && typeof raw.text === 'string' && raw.text.trim() !== '') {
      parts.push(raw.text)
    }
  }
  return parts.join('\n')
}

function parseRawArgs(raw: unknown): Readonly<Record<string, unknown>> {
  if (typeof raw !== 'string' || raw === '' || raw.length > 400_000) return {}
  try {
    const parsed: unknown = JSON.parse(raw)
    return isRecord(parsed) ? parsed : {}
  } catch {
    return {}
  }
}

function argsOf(node: Readonly<Record<string, unknown>>, running: boolean): Readonly<Record<string, unknown>> {
  const call = isRecord(node.call) ? node.call : undefined
  const raw = parseRawArgs(call?.argsRaw ?? (running ? node.argsRaw : undefined))
  if (Object.keys(raw).length > 0) return raw
  return isRecord(node.args) ? node.args : {}
}

function hasToolCallBlock(blocks: unknown): boolean {
  if (!Array.isArray(blocks)) return false
  return blocks.some((block) => {
    if (!isRecord(block)) return false
    const type = stringField(block, 'kind') || stringField(block, 'type')
    return type === 'tool-call' || type === 'tool_call' || type === 'tool_use'
  })
}

function failureOf(node: Readonly<Record<string, unknown>>, resultText: string, t: SessionPanelText): string {
  const error = isRecord(node.error) ? node.error : undefined
  if (error !== undefined) {
    const reason = stringField(error, 'reason') || stringField(error, 'code') || stringField(error, 'name')
    if (reason !== '') return reason
  }
  const firstLine = resultText.split('\n').map(line => line.trim()).find(line => line !== '')
  return firstLine === undefined ? t('evidence.tool.failure') : firstLine.slice(0, 120)
}

function durationOf(node: Readonly<Record<string, unknown>>): number | undefined {
  const callTime = node.callTime
  const time = node.time
  if (typeof callTime !== 'number' || typeof time !== 'number' || time < callTime) return undefined
  return time - callTime
}

function readToolCall(value: unknown, index: number, t: SessionPanelText): RawEvidenceCall | undefined {
  if (!isRecord(value)) return undefined
  const name = stringField(value, 'name') || stringField(value, 'tool') || 'tool'
  const resultText = blockText(value.content)
  const isError = value.isError === true
  const callId = stringField(value, 'callId')
  const durationMs = durationOf(value)
  return {
    id: callId === '' ? `call-${String(index)}` : callId,
    name,
    args: argsOf(value, false),
    resultText,
    isError,
    running: false,
    failure: isError ? failureOf(value, resultText, t) : '',
    ...(durationMs === undefined ? {} : { durationMs }),
  }
}

function readRunningCall(value: unknown, index: number): RawEvidenceCall | undefined {
  if (!isRecord(value)) return undefined
  const name = stringField(value, 'name') || stringField(value, 'tool') || 'tool'
  const callId = stringField(value, 'callId')
  return {
    id: callId === '' ? `running-${String(index)}` : callId,
    name,
    args: argsOf(value, true),
    resultText: '',
    isError: false,
    running: true,
    failure: '',
  }
}

function userNodeIndex(nodes: readonly unknown[]): number {
  for (let index = nodes.length - 1; index >= 0; index -= 1) {
    const node = nodes[index]
    if (isRecord(node) && node.kind === 'user') return index
  }
  return -1
}

function assistantOutput(nodes: readonly unknown[]): { readonly text: string; readonly hasFinal: boolean } {
  let latestText = ''
  let finalText = ''
  for (const raw of nodes) {
    if (!isRecord(raw) || raw.kind !== 'assistant') continue
    const text = blockText(raw.blocks)
    if (text.trim() === '') continue
    latestText = text
    if (!hasToolCallBlock(raw.blocks)) finalText = text
  }
  return finalText !== '' ? { text: finalText, hasFinal: true } : { text: latestText, hasFinal: false }
}

/**
 * 从真实轨迹快照中提取当前轮次的工具调用、运行中调用与最终回答。
 * @param snapshot - 宿主提供的当前会话轨迹快照。
 * @param t - 文案翻译函数；省略时使用中文默认文案。
 * @returns 当前轮次的原始证据执行记录。
 */
export function extractCurrentTurn(
  snapshot: TrajectorySnapshotLike, t: SessionPanelText = defaultSessionPanelText,
): RawEvidenceTurn {
  const allNodes = Array.isArray(snapshot.eventNodes) ? snapshot.eventNodes : []
  const start = userNodeIndex(allNodes)
  if (start < 0) return { hasTurn: false, calls: [], outputText: '', outputRunning: false, turnText: '' }
  const nodes = allNodes.slice(start)
  const textParts: string[] = []
  for (const raw of nodes) {
    if (!isRecord(raw)) continue
    if (raw.kind === 'user' || raw.kind === 'steering') textParts.push(blockText(raw.content))
    else if (raw.kind === 'assistant') textParts.push(blockText(raw.blocks))
  }
  const calls: RawEvidenceCall[] = []
  for (const raw of nodes) {
    if (!isRecord(raw) || raw.kind !== 'tool-result') continue
    const call = readToolCall(raw, calls.length, t)
    if (call !== undefined) calls.push(call)
  }
  const running = Array.isArray(snapshot.runningCalls) ? snapshot.runningCalls : []
  for (const raw of running) {
    const call = readRunningCall(raw, calls.length)
    if (call !== undefined) calls.push(call)
  }
  const output = assistantOutput(nodes)
  const partialText = isRecord(snapshot.partial) ? blockText(snapshot.partial.blocks) : ''
  const outputText = output.hasFinal ? output.text : (partialText.trim() !== '' ? partialText : output.text)
  const liveText = output.hasFinal ? '' : partialText
  return {
    hasTurn: true,
    calls,
    outputText,
    outputRunning: !output.hasFinal && partialText.trim() !== '',
    turnText: [...textParts, liveText].filter(part => part.trim() !== '').join('\n'),
  }
}
