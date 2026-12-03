/**
 * @jest-environment node
 */
import { createUser } from '@/lib/db/users'
import { kvGet, kvSet } from '@/lib/db/kv'
import { deleteAccount } from '@/lib/db/erasure'
import { call, redact, type CreateFn } from '../drafts'

/** A stand-in for OpenAI that records each request and answers with `reply`. */
function stub(reply: unknown): CreateFn & { bodies: Record<string, unknown>[] } {
  const bodies: Record<string, unknown>[] = []
  const fn = (async (body: Record<string, unknown>) => {
    bodies.push(body)
    return typeof reply === 'string' ? reply : JSON.stringify(reply)
  }) as CreateFn & { bodies: Record<string, unknown>[] }
  fn.bodies = bodies
  return fn
}

describe('what never reaches AI', () => {
  it('takes out emails, phone numbers and links', () => {
    expect(redact('Email me at jo@example.com or call 07700 900123, see https://x.co/a')).toBe('Email me at [email] or call [number], see [link]')
  })
})

describe('the one call', () => {
  it('returns the parsed reply, or null when it isn’t JSON', async () => {
    expect(await call('feedback', { model: 'x' }, stub({ pick: 1 }))).toEqual({ pick: 1 })
    expect(await call('feedback', { model: 'x' }, stub('not json'))).toBeNull()
  })

  it('without a key or a stand-in, sends nothing', async () => {
    const key = process.env.OPENAI_API_KEY
    delete process.env.OPENAI_API_KEY
    try {
      expect(await call('feedback', { model: 'x' })).toBeNull()
    } finally {
      if (key !== undefined) process.env.OPENAI_API_KEY = key
    }
  })
})

describe('old question drafts', () => {
  it('a leftover one goes with the account', async () => {
    const user = (await createUser({ email: `drafts-${Date.now()}@example.com`, password: 'a-long-password-1', name: 'Jo Bloggs' } as never)) as { id: string }
    await kvSet(`trainer-draft:${user.id}`, { messageId: 'm', kind: 'saved', text: 'x', from: null, at: new Date().toISOString() })
    await deleteAccount(user.id)
    expect((await kvGet(`trainer-draft:${user.id}`)) ?? null).toBeNull()
  })
})
