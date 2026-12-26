/** Shared persistence semantics and SQLite plugin activation. @module */
import { describe, expect, it } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import { readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { SessionLogOffset, SessionSeq, SessionId } from '@deepseek-ai/dsh-session'
import { SessionPersistenceNotFoundError } from '@deepseek-ai/dsh-session-persistence'
import { createLiveSession, MemorySessionDataService } from '@deepseek-ai/dsh-agent-loop-testkit'
import { meta, oneTurnLog, runPersistenceContract } from '../../session-persistence/tests/contract.ts'
import { persistenceFixture } from './fixtures/persistence.ts'
import { headSegment, storedEvents } from './fixtures/store.ts'

runPersistenceContract('sqlite', async () => {
  const fixture = await persistenceFixture()
  const backend = await fixture.mount('sqlite')
  return {
    context: backend.context,
    persistence: backend.persistence,
    dispose: () => backend.provider.dispose(),
    reopen: async () => {
      const reopened = await fixture.mount('sqlite')
      return { persistence: reopened.persistence, dispose: () => reopened.provider.dispose() }
    },
  }
})

describe('SQLite persistence plugin', () => {
  it('registers the service before creating the database and initializes on first create', async () => {
    const fixture = await persistenceFixture()
    const { persistence } = await fixture.mount('sqlite')
    expect(persistence).toBeDefined()
    expect(await persistence.list()).toEqual([])
    expect(await readdir(fixture.root)).toEqual([])
    const writer = await persistence.create(meta('first-create'))
    await writer.flush()
    await writer.close()
    expect(await readdir(join(fixture.root, '.segments'))).toContain('sessions.sqlite')
  })

  it('stores one complete logical event stream in an independent root segment', async () => {
    const fixture = await persistenceFixture()
    const { persistence, context } = await fixture.mount('sqlite')
    const header = meta('root-segment', '/workspace')
    const events = oneTurnLog()
    const writer = await persistence.create(header)
    await writer.append(events)
    await writer.close()
    await context.fiber.dispose()
    const db = new DatabaseSync(join(fixture.root, '.segments', 'sessions.sqlite'))
    try {
      const stored = db.prepare('SELECT header FROM sessions WHERE session_id = ?').get(header.id)
      expect(JSON.parse(String(stored?.header))).toEqual({ ...header, delegationDepth: 0 })
      const head = headSegment(db, header.id)
      expect(db.prepare('SELECT parent_id, base_seq FROM segments WHERE segment_id = ?').get(head)).toEqual({ parent_id: null, base_seq: 0 })
      expect(storedEvents(db, head)).toEqual(events)
    } finally {
      db.close()
    }
  })

  it('keeps the default JSONL provider independent of SQLite storage', async () => {
    const fixture = await persistenceFixture()
    const { persistence } = await fixture.mount('jsonl')
    const writer = await persistence.create(meta('default-jsonl', '/workspace'))
    await writer.append(oneTurnLog())
    await writer.close()
    expect(await readdir(fixture.root)).not.toContain('.segments')
  })

  it('records the owning tenant and user on the Session row and carries them to forks', async () => {
    const fixture = await persistenceFixture()
    const { persistence, context } = await fixture.mount('sqlite')
    const owner = context.get('sessionPersistenceSqlite')
    expect(owner).toBeDefined()
    const header = meta('owned', '/workspace')
    const events = oneTurnLog()
    const writer = await persistence.create(header)
    await writer.append(events)
    await writer.flush()
    await owner?.setSessionOwner(header.id, { tenant: 7, user: 42 })
    await writer.close()
    const endSeq = SessionLogOffset(events.length)
    const fork = await persistence.create({ ...meta('forked'), isSeeded: true }, {
      inheritedEventCount: endSeq,
      parentSource: { sessionId: header.id, endSeq,
        continuation: [{ type: 'session/end-seed', seq: SessionSeq(endSeq), time: 0, data: { inherited: true } }] },
    })
    await fork.close()
    await context.fiber.dispose()
    const db = new DatabaseSync(join(fixture.root, '.segments', 'sessions.sqlite'))
    try {
      expect(db.prepare('SELECT session_id, tenant_id, user_id FROM session_summary ORDER BY session_id').all()
        .map(row => ({ ...row }))).toEqual([
        { session_id: 'forked', tenant_id: 7, user_id: 42 },
        { session_id: 'owned', tenant_id: 7, user_id: 42 },
      ])
    } finally { db.close() }
  })

  it('refuses to record an owner for a Session absent from SQLite', async () => {
    const fixture = await persistenceFixture()
    const { context } = await fixture.mount('sqlite')
    const owner = context.get('sessionPersistenceSqlite')
    await expect(owner?.setSessionOwner(SessionId('missing'), { tenant: 7, user: 42 }))
      .rejects.toBeInstanceOf(SessionPersistenceNotFoundError)
  })

  it('drains live Session events before provider disposal', async () => {
    const fixture = await persistenceFixture()
    const { persistence, context } = await fixture.mount('sqlite')
    await context.plugin(MemorySessionDataService)
    const session = await createLiveSession(context, { id: meta('shutdown-drain').id })
    await persistence.create(session.header)
    const events = [
      session.append('turn/start', { turn: 1 }),
      session.append('turn/end', { turn: 1, reason: { kind: 'completed' } }),
    ]
    await context.fiber.dispose()
    const reopened = await fixture.mount('sqlite')
    const reader = await reopened.persistence.open(session.id, 'read')
    expect((await reader.read()).events).toEqual(events)
    await reader.close()
  })

  it('reports the final write of buffered live events after provider disposal closes handles', async () => {
    const fixture = await persistenceFixture()
    const { persistence, context, provider } = await fixture.mount('sqlite')
    await context.plugin(MemorySessionDataService)
    const batches: (readonly SessionId[])[] = []
    context.on('session-persistence/flush', (ids) => { batches.push(ids) })
    const session = await createLiveSession(context, { id: meta('shutdown-notified').id })
    await persistence.create(session.header)
    persistence.drainFlushed()
    batches.length = 0
    session.append('turn/start', { turn: 1 })
    session.append('turn/end', { turn: 1, reason: { kind: 'completed' } })
    await provider.dispose()
    expect(batches).toEqual([[session.id]])
  })
})
