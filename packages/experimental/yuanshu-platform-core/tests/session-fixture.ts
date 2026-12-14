/** 为业务测试创建独立的内存会话，匹配当前 SessionData 契约。 */
import { buildSessionHeader, checkSessionLog, type SessionEvent, type SessionHeader, type SessionId } from '@deepseek-ai/dsh-session'
import { Context } from '@deepseek-ai/cordis'
import { MemorySessionDataService } from '@deepseek-ai/dsh-agent-loop-testkit'
import { ArraySessionData } from '@deepseek-ai/dsh-session-data'
import { Session } from '@deepseek-ai/dsh-session-store'

const sessionData = new MemorySessionDataService(new Context())

/** 创建无需持久化服务的空白会话。 */
export function createTestSession(id: SessionId, events?: readonly SessionEvent[], header?: SessionHeader): Session {
  const log = checkSessionLog(id, header ?? buildSessionHeader(id, {}), events, undefined, 'snapshot')
  return Session.fromData(new ArraySessionData(log, sessionData), { mode: 'create' })
}
