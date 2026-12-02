/**
 * @jest-environment node
 */
const mockUser: { current: unknown } = { current: null }
jest.mock('@/lib/auth/session', () => ({ getHubUser: async () => mockUser.current }))
jest.mock('@/lib/portal/guard', () => ({
  isPortalAuthed: async () => true,
  getFounder: async () => ({ email: 'founder@example.com', name: 'Sam Founder' }),
}))
import { GET as memberGet, POST as memberPost } from '@/app/api/hub/trainer/route'
import { GET as threadGet } from '@/app/api/portal/trainer/[userId]/route'
import { POST as decide } from '@/app/api/portal/trainer/[userId]/feedback/route'
import { GET as trainingGet } from '@/app/api/hub/training/route'
import { createUser } from '@/lib/db/users'
import { deleteAccount } from '@/lib/db/erasure'
import { createOrderFromCheckout } from '@/lib/orders/service'
import { MOCK_CATALOGUE } from '@/lib/catalogue'
import { saveServiceSettings, saveTrainerProfile } from '@/lib/offer/store'
import { newPlan } from '@/lib/training/edit'
import { getTraining, saveTraining } from '@/lib/training/store'
import type { StrengthSession, TrainingPlan, TrainingPrefs } from '@/lib/training/types'
import { applyChange, cleanChange, cleanReasons, cleanTarget, describeChange, noteFor, suggestChange, swapOptions } from '../feedback'
import { FEEDBACK_COPY as F } from '../feedback-copy'
import { getSuggestions, makeSuggestion } from '../feedback-draft'
import { getThread } from '../store'
import type { CreateFn } from '../drafts'
import type { MemberTrainerView } from '../types'

process.env.NOTIFY_TEST_ALLOWLIST = '@example.com'

const NOW = new Date('2026-12-02T10:00:00Z')
const prefs: TrainingPrefs = { days: [0, 2, 4], minutes: 45, focus: 'muscle', split: 'auto', equipment: 'gym', experience: 'some', avoid: [], activities: [], trainAt: null }
const by = { name: 'Sam', reason: 'After your feedback', at: NOW.toISOString() }

const plan = () => newPlan('u-feedback', prefs, NOW)
const firstLift = (p: TrainingPlan) => {
  const s = p.sessions.find((x): x is StrengthSession => x.type === 'strength')!
  return { s, ex: s.exercises[0] }
}

/** A stand-in for OpenAI: records what was sent, answers with `reply`. */
function stub(reply: unknown): CreateFn & { bodies: Record<string, unknown>[] } {
  const bodies: Record<string, unknown>[] = []
  const fn = (async (body: Record<string, unknown>) => {
    bodies.push(body)
    return JSON.stringify(reply)
  }) as CreateFn & { bodies: Record<string, unknown>[] }
  fn.bodies = bodies
  return fn
}

describe('what they can say', () => {
  it('keeps only reasons that fit the target, once each, in the shown order', () => {
    expect(cleanReasons(['hurts', 'too-hard', 'hurts', 'nonsense'], { kind: 'exercise', sessionId: 's', exerciseId: 'e' })).toEqual(['too-hard', 'hurts'])
    expect(cleanReasons(['too-long', 'no-kit'], { kind: 'plan' })).toEqual(['too-long'])
    expect(cleanReasons('too-hard', { kind: 'plan' })).toEqual([])
  })

  it('only takes an exercise that is in their plan now', () => {
    const p = plan()
    const { s, ex } = firstLift(p)
    expect(cleanTarget({ kind: 'exercise', sessionId: s.id, exerciseId: ex.id }, p)).toEqual({ kind: 'exercise', sessionId: s.id, exerciseId: ex.id })
    expect(cleanTarget({ kind: 'exercise', sessionId: s.id, exerciseId: 'not-there' }, p)).toBeNull()
    expect(cleanTarget({ kind: 'plan' }, p)).toEqual({ kind: 'plan' })
    expect(cleanTarget({ kind: 'plan' }, null)).toBeNull()
  })
})

describe('the rules’ suggestion', () => {
  it('one exercise: fewer sets when too hard, more when too easy', () => {
    const p = plan()
    const { s, ex } = firstLift(p)
    const target = { kind: 'exercise' as const, sessionId: s.id, exerciseId: ex.id }
    expect(suggestChange(p, { target, reasons: ['too-hard'] }).edits).toEqual([{ sessionId: s.id, exerciseId: ex.id, sets: ex.sets - 1 }])
    expect(suggestChange(p, { target, reasons: ['too-easy'] }).edits).toEqual([{ sessionId: s.id, exerciseId: ex.id, sets: ex.sets + 1 }])
    expect(describeChange(p, suggestChange(p, { target, reasons: ['too-hard'] }))[0]).toMatch(new RegExp(`${ex.sets} sets to ${ex.sets - 1}$`))
  })

  it('no kit, not enjoying it, or it hurts: a swap that suits their setup, and the AI’s pick only from those', () => {
    const p = plan()
    const { s, ex } = firstLift(p)
    const target = { kind: 'exercise' as const, sessionId: s.id, exerciseId: ex.id }
    const options = swapOptions(p, s.id, ex.id)
    expect(options.length).toBeGreaterThan(1)
    expect(suggestChange(p, { target, reasons: ['no-kit'] }).edits[0].swapTo).toBe(options[0].id)
    expect(suggestChange(p, { target, reasons: ['dislike'] }, options[1].id).edits[0].swapTo).toBe(options[1].id)
    // Something the rules don't allow is ignored.
    expect(suggestChange(p, { target, reasons: ['dislike'] }, 'not-an-option').edits[0].swapTo).toBe(options[0].id)
    expect(noteFor({ target, reasons: ['hurts'] }, ['swap a for b'])).toContain(F.notePain)
  })

  it('the whole plan: shorter sessions or a day fewer change the setup; too hard takes a set off each lift', () => {
    const p = plan()
    expect(suggestChange(p, { target: { kind: 'plan' }, reasons: ['too-long'] })).toEqual({ edits: [], prefs: { minutes: 30 } })
    expect(suggestChange(p, { target: { kind: 'plan' }, reasons: ['too-many-days'] })).toEqual({ edits: [], prefs: { days: [0, 2] } })
    const lines = describeChange(p, { edits: [], prefs: { minutes: 30, days: [0, 2] } })
    expect(lines).toEqual([F.lineMinutes(45, 30), F.lineDays('Mon, Wed, Fri', 'Mon, Wed')])
    const harder = suggestChange(p, { target: { kind: 'plan' }, reasons: ['too-hard'] })
    expect(harder.edits.length).toBeGreaterThan(0)
    expect(harder.edits.every((e) => typeof e.sets === 'number')).toBe(true)
  })

  it('nothing to go on: no change, for the founders to decide', () => {
    const p = plan()
    const { s, ex } = firstLift(p)
    expect(suggestChange(p, { target: { kind: 'exercise', sessionId: s.id, exerciseId: ex.id }, reasons: ['other'] })).toEqual({ edits: [], prefs: null })
  })
})

describe('making it, once a person says yes', () => {
  it('under the trainer’s name, within the rules', () => {
    const p = plan()
    const { s, ex } = firstLift(p)
    const done = applyChange(p, { edits: [{ sessionId: s.id, exerciseId: ex.id, sets: 2 }], prefs: null }, by, NOW)!
    const after = done.sessions.find((x) => x.id === s.id) as StrengthSession
    expect(after.exercises[0]).toMatchObject({ sets: 2, changedBy: { name: 'Sam' } })
    // A swap to something that doesn't suit them changes nothing.
    expect(applyChange(p, { edits: [{ sessionId: s.id, exerciseId: ex.id, swapTo: 'not-an-exercise' }], prefs: null }, by, NOW)).toBeNull()
    // A setup change rebuilds what it touches.
    expect(applyChange(p, { edits: [], prefs: { minutes: 30 } }, by, NOW)!.prefs.minutes).toBe(30)
  })

  it('reads an amended change safely', () => {
    const p = plan()
    expect(cleanChange({ prefs: { minutes: 31, days: [9, 1] } }, p)).toEqual({ edits: [], prefs: { days: [1] } })
    expect(cleanChange({ edits: [{ sessionId: 1 }] }, p)).toBeNull()
    expect(cleanChange(null, p)).toBeNull()
  })
})

describe('the AI’s part', () => {
  it('reads a comment with no reason ticked, and picks an alternative only from the allowed list', async () => {
    const p = plan()
    const { s, ex } = firstLift(p)
    const options = swapOptions(p, s.id, ex.id)
    const create = stub({ reason: 'no-kit', pick: 1 })
    const out = await makeSuggestion({ plan: p, messageId: 'm1', feedback: { target: { kind: 'exercise', sessionId: s.id, exerciseId: ex.id }, reasons: [] }, comment: 'My gym has no barbell. Email me at jo@example.com', ai: true }, NOW, create)
    expect(out).toMatchObject({ source: 'ai', edits: [{ swapTo: options[1].id }] })
    const sent = JSON.stringify(create.bodies[0])
    expect(sent).not.toContain('jo@example.com')
    expect(sent).toContain('store')
  })

  it('an answer out of range, or none, leaves the rules’ own', async () => {
    const p = plan()
    const { s, ex } = firstLift(p)
    const options = swapOptions(p, s.id, ex.id)
    const out = await makeSuggestion({ plan: p, messageId: 'm2', feedback: { target: { kind: 'exercise', sessionId: s.id, exerciseId: ex.id }, reasons: ['dislike'] }, comment: 'Boring.', ai: true }, NOW, stub({ reason: 'none', pick: 99 }))
    expect(out).toMatchObject({ source: 'rules', edits: [{ swapTo: options[0].id }] })
  })

  it('never for pain or anything medical, nor while AI drafts are off', async () => {
    const p = plan()
    const { s, ex } = firstLift(p)
    const target = { kind: 'exercise' as const, sessionId: s.id, exerciseId: ex.id }
    const pain = stub({ reason: 'too-easy', pick: 0 })
    const hurt = await makeSuggestion({ plan: p, messageId: 'm3', feedback: { target, reasons: [] }, comment: 'My knee hurts on these', ai: true }, NOW, pain)
    expect(pain.bodies).toHaveLength(0)
    expect(hurt).toMatchObject({ pain: true, source: 'rules' })
    expect(hurt.edits[0].swapTo).toBeTruthy()
    expect(hurt.note).toContain(F.notePain)
    const medical = stub({ reason: 'too-easy', pick: 0 })
    await makeSuggestion({ plan: p, messageId: 'm4', feedback: { target, reasons: [] }, comment: 'My doctor said my blood pressure is high', ai: true }, NOW, medical)
    expect(medical.bodies).toHaveLength(0)
    const off = stub({ reason: 'too-easy', pick: 0 })
    await makeSuggestion({ plan: p, messageId: 'm5', feedback: { target, reasons: [] }, comment: 'Not sure about this one', ai: false }, NOW, off)
    expect(off.bodies).toHaveLength(0)
  })
})

describe('end to end: the member tells the trainer, a founder decides', () => {
  let n = 0
  async function member() {
    const email = `feedback-${Date.now()}-${n++}@example.com`
    const user = (await createUser({ email, name: 'Jo Bloggs' })) as { id: string; email: string; name: string | null }
    await createOrderFromCheckout({ channel: 'quiz', email, userId: user.id, status: 'paid', lines: [{ sku: null, productId: MOCK_CATALOGUE[0].id, title: 'x', quantity: 1, unitPrice: 20 }] } as never)
    const p = newPlan(user.id, prefs, new Date())
    await saveTraining({ v: 1, userId: user.id, readiness: { cleared: true, at: new Date().toISOString() }, plan: p })
    mockUser.current = user
    return { user, p }
  }
  const post = (body: unknown) => new Request('http://x', { method: 'POST', body: JSON.stringify(body) })
  const params = (userId: string) => ({ params: Promise.resolve({ userId }) })

  beforeAll(async () => {
    await saveServiceSettings({ trainer: true, training: true, coaching: true })
    await saveTrainerProfile({ name: 'Sam', dailyLimit: 5, aiDrafts: false })
  })
  afterAll(async () => {
    await saveServiceSettings({ trainer: false, training: false, coaching: false })
  })

  it('approved: the plan changes under the trainer’s name, with the note, and nothing before', async () => {
    const { user, p } = await member()
    const { s, ex } = firstLift(p)
    const sent = await memberPost(post({ action: 'feedback', target: { kind: 'exercise', sessionId: s.id, exerciseId: ex.id }, reasons: ['too-hard'], comment: 'Form goes on the last set.' }))
    expect(sent.status).toBe(200)
    const view = (await sent.json()) as MemberTrainerView
    expect(view.messages.at(-1)).toMatchObject({ kind: 'feedback', feedback: { state: 'waiting', reasons: ['too-hard'], comment: 'Form goes on the last set.' } })
    // Nothing has changed in the plan yet, and the plan screen says it's with the trainer.
    expect(((await getTraining(user.id)).plan!.sessions.find((x) => x.id === s.id) as StrengthSession).exercises[0].sets).toBe(ex.sets)
    const state = await (await trainingGet()).json()
    expect(state.feedback).toEqual({ exercises: [`${s.id}:${ex.id}`], plan: false })

    // The founders see it with the rules' suggestion.
    const opened = await (await threadGet(new Request('http://x'), params(user.id))).json()
    const messageId = view.messages.at(-1)!.id
    expect(opened.feedback[messageId].suggestion).toMatchObject({ edits: [{ sets: ex.sets - 1 }], source: 'rules' })
    expect(Object.keys(await getSuggestions(user.id))).toContain(messageId)

    // Approve without a note: refused, nothing changes.
    expect((await decide(post({ messageId, action: 'approve', note: '' }), params(user.id))).status).toBe(400)
    const ok = await decide(post({ messageId, action: 'approve', note: 'One set fewer while the form settles.' }), params(user.id))
    expect(ok.status).toBe(200)
    const after = (await getTraining(user.id)).plan!
    expect((after.sessions.find((x) => x.id === s.id) as StrengthSession).exercises[0]).toMatchObject({ sets: ex.sets - 1, changedBy: { name: 'Sam', reason: 'After your feedback: too hard' } })
    expect(after.changes?.at(-1)).toMatchObject({ by: 'trainer', name: 'Sam' })
    const thread = (await getThread(user.id))!
    expect(thread.waiting).toBe(false)
    expect(thread.messages.find((m) => m.id === messageId)?.feedback?.state).toBe('changed')
    expect(thread.messages.at(-1)).toMatchObject({ from: 'trainer', kind: 'change', answers: messageId, text: 'One set fewer while the form settles.' })
    expect(await getSuggestions(user.id)).toEqual({})
    // Decided once: a second go finds nothing waiting.
    expect((await decide(post({ messageId, action: 'approve', note: 'Again' }), params(user.id))).status).toBe(404)
    // The member's view never says which founder decided.
    expect(JSON.stringify(await (await memberGet(new Request('http://x/api/hub/trainer'))).json())).not.toContain('Sam Founder')
  })

  it('amended: the founders’ own change, still within the rules', async () => {
    const { user, p } = await member()
    const { s, ex } = firstLift(p)
    const view = (await (await memberPost(post({ action: 'feedback', target: { kind: 'exercise', sessionId: s.id, exerciseId: ex.id }, reasons: ['no-kit'] }))).json()) as MemberTrainerView
    const messageId = view.messages.at(-1)!.id
    const options = swapOptions(p, s.id, ex.id)
    const pick = options[options.length - 1].id
    const ok = await decide(post({ messageId, action: 'approve', note: 'Swapped for one your gym has.', change: { edits: [{ sessionId: s.id, exerciseId: ex.id, swapTo: pick }] } }), params(user.id))
    expect(ok.status).toBe(200)
    expect((((await getTraining(user.id)).plan!.sessions.find((x) => x.id === s.id)) as StrengthSession).exercises.some((x) => x.id === pick && x.changedBy?.name === 'Sam')).toBe(true)
  })

  it('kept: the plan stays as it is, with a note saying why', async () => {
    const { user } = await member()
    const view = (await (await memberPost(post({ action: 'feedback', target: { kind: 'plan' }, reasons: ['too-many-days'] }))).json()) as MemberTrainerView
    const messageId = view.messages.at(-1)!.id
    const before = (await getTraining(user.id)).plan!
    expect((await decide(post({ messageId, action: 'keep', note: 'Three days is the least that moves things on; try shorter sessions first.' }), params(user.id))).status).toBe(200)
    expect((await getTraining(user.id)).plan!.prefs.days).toEqual(before.prefs.days)
    expect((await getThread(user.id))!.messages.find((m) => m.id === messageId)?.feedback?.state).toBe('kept')
  })

  it('refuses feedback on an exercise no longer in the plan, and goes with the account', async () => {
    const { user, p } = await member()
    const { s } = firstLift(p)
    expect((await memberPost(post({ action: 'feedback', target: { kind: 'exercise', sessionId: s.id, exerciseId: 'gone' }, reasons: ['too-hard'] }))).status).toBe(409)
    expect((await memberPost(post({ action: 'feedback', target: { kind: 'plan' }, reasons: [] }))).status).toBe(400)
    await memberPost(post({ action: 'feedback', target: { kind: 'plan' }, reasons: ['too-long'] }))
    expect(Object.keys(await getSuggestions(user.id))).toHaveLength(1)
    await deleteAccount(user.id)
    expect(await getSuggestions(user.id)).toEqual({})
  })
})
