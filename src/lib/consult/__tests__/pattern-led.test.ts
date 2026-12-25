/**
 * The pattern-led consult (phase 4): goals and about you, then straight into
 * Amp's pattern round, then what they already take, the safety check and the
 * review. Driven through the real flow reducer, with a simulated person
 * answering the round.
 */

import { flowReducer, initialFlow, isAnswered, sectionProgress, visibleScenes, backStep, type FlowState } from '../flow'
import { scoreNeeds, consultGate } from '../engine'
import { summarise } from '../summary'
import { buildRead } from '../read'
import { READ_COPY } from '../read-copy'
import {
  answerRound,
  backInRound,
  finishRound,
  keepGoing,
  newRound,
  roundHeading,
  roundView,
  sayOf,
  seeTurn,
  settle,
  stopRound,
  matchesOf,
  whoOf,
} from '../patterns/round'
import { patternEffects } from '../patterns/effects'
import { MOCK_CATALOGUE } from '@/lib/catalogue'
import { QUESTION_BY_ID, TRAINS_GATE } from '../patterns/questions'
import { PATTERN_BY_ID } from '../patterns/patterns'
import { honest, plant, rng, healthy, type Truth } from '../patterns/simulate'
import type { ConsultAnswers } from '../types'

const start = (): FlowState => {
  let s = initialFlow('c_test', 0)
  s = flowReducer(s, { type: 'version', engine: 'patterns' })
  return s
}

/** Goals and about you, answered; on the round. */
function toRound(goals: ConsultAnswers['goals'] = ['energy']): FlowState {
  let s = start()
  s = flowReducer(s, { type: 'answer', patch: { goals } })
  s = flowReducer(s, { type: 'next' })
  s = flowReducer(s, { type: 'answer', patch: { age: '35-44', sex: 'female' } })
  s = flowReducer(s, { type: 'next' })
  return s
}

/** Answer the round as this person until it shows something other than a question (the turn is passed). */
function play(s: FlowState, truth: Truth, seed = 1): FlowState {
  const rand = rng(seed)
  const answer = honest(truth)
  for (let i = 0; i < 60; i++) {
    const v = roundView(s.answers)
    if (v.kind === 'turn') {
      s = flowReducer(s, { type: 'answer', patch: { patterns: seeTurn(s.answers) } })
      continue
    }
    if (v.kind !== 'question') return s
    s = flowReducer(s, { type: 'answer', patch: { patterns: answerRound(s.answers, v.question.id, answer(v.question, rand)) } })
  }
  return s
}

describe('the pattern-led consult', () => {
  it('asks goals and about you, then goes straight into Amp’s round', () => {
    const s = start()
    expect(visibleScenes(s.answers)).toEqual(['goals', 'about', 'patterns', 'shelf', 'circuit', 'review'])
    const r = toRound()
    expect(r.sceneId).toBe('patterns')
    expect(r.answers.patterns).toBeNull()
    expect(roundView(r.answers).kind).toBe('question')
  })

  it('keeps the classic consult exactly as it was', () => {
    const s = initialFlow('c_test', 0)
    expect(s.answers.engine).toBeNull()
    expect(visibleScenes(s.answers)).not.toContain('patterns')
    expect(visibleScenes(s.answers)).toContain('sleep')
  })

  it('only takes the version before the first scene is left', () => {
    let s = initialFlow('c_test', 0)
    s = flowReducer(s, { type: 'answer', patch: { goals: ['sleep'] } })
    s = flowReducer(s, { type: 'next' })
    expect(flowReducer(s, { type: 'version', engine: 'patterns' }).answers.engine).toBeNull()
  })

  it('runs the round to the reveal, then straight on to what they already take', () => {
    const truth = plant(['short-on-sleep'], rng(7))
    let s = play({ ...toRound(), answers: { ...toRound().answers, patterns: newRound('c_test') } }, truth)
    const reveal = roundView(s.answers)
    expect(reveal.kind).toBe('reveal')
    expect(isAnswered('patterns', s.answers)).toBe(false)
    s = flowReducer(s, { type: 'answer', patch: { patterns: finishRound(s.answers) } })
    expect(isAnswered('patterns', s.answers)).toBe(true)
    s = flowReducer(s, { type: 'next' })
    expect(s.sceneId).toBe('shelf')
  })

  it('finds a planted pattern, and it shapes the stack with its own reason line', () => {
    const truth = plant(['short-on-sleep'], rng(7))
    const s = play({ ...toRound(), answers: { ...toRound().answers, patterns: newRound('c_test') } }, truth)
    const v = roundView(s.answers)
    if (v.kind !== 'reveal') throw new Error('expected the reveal')
    expect(v.matches[0].id).toBe('short-on-sleep')
    const needs = scoreNeeds(s.answers)
    expect(needs.sleep.sources.map((x) => x.why)).toContain(PATTERN_BY_ID['short-on-sleep'].because)
    expect(summarise('patterns', { ...s.answers, patterns: finishRound(s.answers) })).toContain('Short on sleep')
  })

  it('reads back what the round found on the results page, with no profile it never asked for', () => {
    const truth = plant(['short-on-sleep'], rng(7))
    const s = play({ ...toRound(), answers: { ...toRound().answers, patterns: newRound('c_test') } }, truth)
    const engine = { ranked: [], notes: [], unmetGoals: [] }
    const done = { ...s.answers, patterns: finishRound(s.answers) }
    const read = buildRead({ consultId: 'c_test', answers: done, engine })
    // The same leads, in the same order, as the reveal showed.
    const names = matchesOf(done).map((m) => m.name)
    expect(names[0]).toBe('Short on sleep')
    expect(read.words).toBe(READ_COPY.roundFound(names))
    expect(read.closest).toBe('Short on sleep')
    expect(summarise('patterns', done)).toBe(names.join(', '))
    expect(read.profile).toBeNull()
    expect(read.patterns).toEqual([])
    // After "Not quite", it isn't read back either.
    const notQuite = { ...done, patterns: sayOf(done, 'short-on-sleep', 'not-quite') }
    expect(buildRead({ consultId: 'c_test', answers: notQuite, engine }).words).not.toContain('hort on sleep')
  })

  it('leaves a finding out of the stack when the person says "Not quite"', () => {
    const truth = plant(['short-on-sleep'], rng(7))
    let s = play({ ...toRound(), answers: { ...toRound().answers, patterns: newRound('c_test') } }, truth)
    s = flowReducer(s, { type: 'answer', patch: { patterns: sayOf(s.answers, 'short-on-sleep', 'not-quite') } })
    expect(patternEffects(s.answers).some((e) => e.pattern.id === 'short-on-sleep')).toBe(false)
    expect(scoreNeeds(s.answers).sleep.sources.map((x) => x.why)).not.toContain(PATTERN_BY_ID['short-on-sleep'].because)
  })

  it('keeps caffeine out for someone wired and tired', () => {
    const truth = plant(['wired-and-tired'], rng(3))
    let found = false
    for (let seed = 1; seed <= 6 && !found; seed++) {
      const s = play({ ...toRound(['sleep']), answers: { ...toRound(['sleep']).answers, patterns: newRound(`c_${seed}`) } }, truth, seed)
      if (!patternEffects(s.answers).some((e) => e.found && e.pattern.id === 'wired-and-tired')) continue
      found = true
      const consent = { accepted: true as const, version: 'test', at: '2026-09-25T00:00:00Z' }
      expect(consultGate({ ...s.answers, circuit: { flags: [], none: true }, healthConsent: consent }).exclude.has('caffeine')).toBe(true)
    }
    expect(found).toBe(true)
  })

  it('never ends without a match, and says when it’s only a first guess', () => {
    const s = play({ ...toRound(), answers: { ...toRound().answers, patterns: newRound('c_test') } }, healthy())
    const v = roundView(s.answers)
    if (v.kind !== 'reveal') throw new Error('expected the reveal')
    expect(v.verdict.nothingFound).toBe(true)
    expect(v.matches).toHaveLength(1)
    expect(v.matches[0].sure).toBe(1)
    // A guess never sends anyone to their GP.
    expect(v.matches[0].kind).not.toBe('signpost')
    expect(roundHeading(v)).toMatchObject({ heading: v.matches[0].name, kicker: 'Most like you' })
  })

  it('always matches someone, whatever they tap, within 18 questions', () => {
    for (let seed = 1; seed <= 25; seed++) {
      let s = { ...toRound(), answers: { ...toRound().answers, patterns: newRound(`c_${seed}`) } }
      const rand = rng(seed)
      for (let i = 0; i < 60; i++) {
        const v = roundView(s.answers)
        if (v.kind === 'reveal') break
        s = { ...s, answers: { ...s.answers, patterns: v.kind === 'turn' ? seeTurn(s.answers) : answerRound(s.answers, v.question.id, v.question.options[Math.floor(rand() * v.question.options.length)].id) } }
      }
      const v = roundView(s.answers)
      if (v.kind !== 'reveal') throw new Error('expected the reveal')
      expect(v.asked).toBeLessThanOrEqual(18)
      expect(v.matches.length).toBeGreaterThan(0)
    }
  })

  it('moves on to the next match after "Not me", and can put it back', () => {
    const s = play({ ...toRound(), answers: { ...toRound().answers, patterns: newRound('c_test') } }, plant(['short-on-sleep'], rng(7)))
    const out = { ...s.answers, patterns: sayOf(s.answers, 'short-on-sleep', 'not-quite') }
    expect(matchesOf(out)[0].id).not.toBe('short-on-sleep')
    expect(matchesOf({ ...out, patterns: sayOf(out, 'short-on-sleep', 'not-quite') })[0].id).toBe('short-on-sleep')
  })

  it('leaves a pre-workout out unless they train and performance is a goal', () => {
    const consent = { accepted: true as const, version: 'test', at: '2026-09-25T00:00:00Z' }
    const pre = MOCK_CATALOGUE.find((p) => p.swapGroup === 'pre-workout-stim')!
    const with_ = (goals: ConsultAnswers['goals'], o: string) => consultGate({ ...toRound(goals).answers, patterns: { ...newRound('c'), answers: [{ q: TRAINS_GATE, o }] }, circuit: { flags: [], none: true }, healthConsent: consent }).keepOut(pre)
    expect(with_(['energy'], 'three-or-four-times')).toBe('performance isn’t one of your goals')
    expect(with_(['energy', 'performance'], 'not-at-the-moment')).toBe('it’s made for training')
    expect(with_(['performance'], 'three-or-four-times')).toBeNull()
  })

  it('offers "See my results" from the twelfth answer, and "Keep going" after', () => {
    let s = toRound()
    s = { ...s, answers: { ...s.answers, patterns: newRound('c_test') } }
    const answer = honest(healthy())
    const rand = rng(2)
    while (s.answers.patterns!.answers.length < 12) {
      const v = roundView(s.answers)
      if (v.kind === 'turn') {
        s = { ...s, answers: { ...s.answers, patterns: seeTurn(s.answers) } }
        continue
      }
      if (v.kind !== 'question') throw new Error('expected a question')
      expect(v.canStop).toBe(false)
      s = { ...s, answers: { ...s.answers, patterns: answerRound(s.answers, v.question.id, answer(v.question, rand)) } }
    }
    const v = roundView(s.answers)
    if (v.kind === 'question') expect(v.canStop).toBe(true)
    s = { ...s, answers: { ...s.answers, patterns: stopRound(s.answers) } }
    const reveal = roundView(s.answers)
    expect(reveal.kind).toBe('reveal')
    if (reveal.kind === 'reveal') expect(reveal.canKeepGoing).toBe(true)
    s = { ...s, answers: { ...s.answers, patterns: keepGoing(s.answers) } }
    expect(roundView(s.answers).kind === 'question' || roundView(s.answers).kind === 'turn').toBe(true)
  })

  it('asks the mood check as the eighth question, so it’s in before "See my results"', () => {
    let s = toRound()
    s = { ...s, answers: { ...s.answers, patterns: newRound('c_test') } }
    const answer = honest(healthy())
    const rand = rng(4)
    const asked: string[] = []
    for (let i = 0; i < 8; i++) {
      const v = roundView(s.answers)
      if (v.kind !== 'question') throw new Error('expected a question')
      asked.push(v.question.id)
      s = { ...s, answers: { ...s.answers, patterns: answerRound(s.answers, v.question.id, answer(v.question, rand)) } }
    }
    expect(asked[7]).toBe('ms-flat')
  })

  it('learns whether they train from its own question, and asks training questions only after a yes', () => {
    let a: ConsultAnswers = { ...toRound().answers, patterns: newRound('c_test') }
    expect(whoOf(a).trains).toBeNull()
    a = { ...a, patterns: answerRound(a, TRAINS_GATE, 'not-at-the-moment') }
    expect(whoOf(a).trains).toBe(false)
    a = { ...a, patterns: { ...a.patterns!, answers: [{ q: TRAINS_GATE, o: 'three-or-four-times' }] } }
    expect(whoOf(a).trains).toBe(true)
  })

  it('takes one answer back at a time with Back, then leaves the round', () => {
    let s = toRound()
    s = { ...s, answers: { ...s.answers, patterns: newRound('c_test') } }
    const v = roundView(s.answers)
    if (v.kind !== 'question') throw new Error('expected a question')
    s = { ...s, answers: { ...s.answers, patterns: answerRound(s.answers, v.question.id, v.question.options[0].id) } }
    const back = backStep(s)
    expect(back).toEqual({ type: 'answer', patch: { patterns: { ...s.answers.patterns!, answers: [] } } })
    s = flowReducer(s, back!)
    expect(backInRound(s.answers)).toBeNull()
    expect(backStep(s)).toEqual({ type: 'back' })
  })

  it('settles a lead in at most three questions, then returns to the results', () => {
    const truth = plant(['low-sunlight'], rng(11))
    let s = toRound()
    s = { ...s, answers: { ...s.answers, patterns: newRound('c_test') } }
    // Stop early, so there's something worth settling.
    const answer = honest(truth)
    const rand = rng(11)
    for (let i = 0; i < 10; i++) {
      const v = roundView(s.answers)
      if (v.kind === 'turn') {
        s = { ...s, answers: { ...s.answers, patterns: seeTurn(s.answers) } }
        continue
      }
      if (v.kind !== 'question') break
      s = { ...s, answers: { ...s.answers, patterns: answerRound(s.answers, v.question.id, answer(v.question, rand)) } }
    }
    s = { ...s, answers: { ...s.answers, patterns: stopRound(s.answers) } }
    const reveal = roundView(s.answers)
    if (reveal.kind !== 'reveal') throw new Error('expected the reveal')
    const lead = reveal.matches.find((p) => p.settleIn > 0)
    if (!lead) return
    s = { ...s, answers: { ...s.answers, patterns: settle(s.answers, lead.id) } }
    let asked = 0
    while (roundView(s.answers).kind === 'question') {
      const v = roundView(s.answers)
      if (v.kind !== 'question') break
      expect(v.settling?.name).toBe(lead.name)
      s = { ...s, answers: { ...s.answers, patterns: answerRound(s.answers, v.question.id, answer(v.question, rand)) } }
      asked++
    }
    expect(asked).toBeGreaterThan(0)
    expect(asked).toBeLessThanOrEqual(3)
    expect(roundView(s.answers).kind).toBe('reveal')
  })

  it('fills the round’s cell of the meter as Amp gets surer', () => {
    let s = toRound()
    s = { ...s, answers: { ...s.answers, patterns: newRound('c_test') } }
    const before = sectionProgress(s).find((x) => x.id === 'patterns')!.fill
    const answer = honest(plant(['always-on'], rng(5)))
    const rand = rng(5)
    for (let i = 0; i < 12; i++) {
      const v = roundView(s.answers)
      if (v.kind === 'turn') s = { ...s, answers: { ...s.answers, patterns: seeTurn(s.answers) } }
      else if (v.kind === 'question') s = { ...s, answers: { ...s.answers, patterns: answerRound(s.answers, v.question.id, answer(v.question, rand)) } }
    }
    const after = sectionProgress(s).find((x) => x.id === 'patterns')!.fill
    expect(after).toBeGreaterThan(before)
    expect(after).toBeLessThan(1)
  })

  it('puts the meter’s cells in the order they’re asked: the round before the shelf', () => {
    expect(sectionProgress(toRound()).map((x) => x.id)).toEqual(['you', 'patterns', 'body', 'check'])
  })

  it('words every question it might show from the bank', () => {
    const s = toRound()
    const v = roundView({ ...s.answers, patterns: newRound('c_test') })
    if (v.kind !== 'question') throw new Error('expected a question')
    expect(QUESTION_BY_ID[v.question.id]).toBeDefined()
    expect(roundHeading(v).heading).toBe(v.question.text)
  })
})
