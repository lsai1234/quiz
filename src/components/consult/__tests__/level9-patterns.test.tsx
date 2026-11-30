import { fireEvent, render, screen, within } from '@testing-library/react'
import axe from 'axe-core'
import { initialFlow, type FlowState } from '@/lib/consult/flow'
import { EMPTY_ANSWERS, type ConsultAnswers } from '@/lib/consult/types'
import { answerRound, newRound, roundView, seeTurn, stopRound, toHelps } from '@/lib/consult/patterns/round'
import { honest, plant, rng } from '@/lib/consult/patterns/simulate'
import { resetQuizArm } from '@/lib/experiments/client'
import { AmpConsult } from '../AmpConsult'
import { heading } from './drive'

/**
 * The pattern-led consult's round on screen (phase 4): a question at a time
 * with the bar that fills, Back, comfort mode, the keyboard, "See my
 * results", the reveal, "What helps", and on to the rest of the consult.
 */

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  resetQuizArm()
})

const BASE: Partial<ConsultAnswers> = { engine: 'patterns', route: 'deep', goals: ['energy'], age: '35-44', sex: 'male', comfortOffered: true }

const at = (answers: Partial<ConsultAnswers> = {}): FlowState => ({
  ...initialFlow('r1', 0, BASE),
  sceneId: 'patterns',
  history: ['goals', 'about'],
  answers: { ...EMPTY_ANSWERS, ...BASE, patterns: newRound('r1'), ...answers },
})

/** Someone short on sleep, answered this far into the round (turn seen). */
function played(n: number, over: Partial<ConsultAnswers> = {}): ConsultAnswers {
  const truth = plant(['short-on-sleep'], rng(7))
  const answer = honest(truth)
  const rand = rng(7)
  let a: ConsultAnswers = { ...EMPTY_ANSWERS, ...BASE, patterns: newRound('r1'), ...over }
  for (let i = 0; i < 60 && a.patterns!.answers.length < n; i++) {
    const v = roundView(a)
    if (v.kind === 'turn') a = { ...a, patterns: seeTurn(a) }
    else if (v.kind === 'question') a = { ...a, patterns: answerRound(a, v.question.id, answer(v.question, rand)) }
    else break
  }
  return a
}

async function audit(container: Element) {
  const result = await axe.run(container, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } })
  return result.violations.map((v) => `${v.id}: ${v.help} — ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)
}

const radios = () => within(screen.getByRole('radiogroup')).getAllByRole('radio')

describe('the round, a question at a time', () => {
  it('puts the question in the heading, with a bar that fills and no count', () => {
    render(<AmpConsult initial={at()} />)
    const first = roundView(at().answers)
    if (first.kind !== 'question') throw new Error('expected a question')
    expect(heading()).toHaveTextContent(first.question.text)
    const bar = screen.getByRole('progressbar', { name: /Amp’s read/ })
    expect(bar).toHaveAttribute('aria-valuetext')
    expect(screen.queryByText(/\d+ of \d+/)).toBeNull()
    expect(screen.getByText(/Why I’m asking:/)).toBeInTheDocument()
  })

  it('moves on with a tap, and Back takes the answer back', () => {
    render(<AmpConsult initial={at()} />)
    const before = heading().textContent
    fireEvent.click(radios()[0])
    expect(heading().textContent).not.toBe(before)
    fireEvent.click(screen.getByRole('button', { name: 'Back' }))
    expect(heading().textContent).toBe(before)
  })

  it('lets arrow keys move without answering', () => {
    render(<AmpConsult initial={at()} />)
    const before = heading().textContent
    const [one, two] = radios()
    one.focus()
    fireEvent.keyDown(screen.getByRole('radiogroup'), { key: 'ArrowDown' })
    expect(document.activeElement).toBe(two)
    expect(heading().textContent).toBe(before)
  })

  it('in comfort mode, a tap selects and Next answers', () => {
    render(<AmpConsult initial={at({ comfort: true })} />)
    const before = heading().textContent
    fireEvent.click(radios()[0])
    expect(heading().textContent).toBe(before)
    expect(radios()[0]).toHaveAttribute('aria-checked', 'true')
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(heading().textContent).not.toBe(before)
  })

  it('offers "See my results" from the eighth answer, and shows the read', () => {
    render(<AmpConsult initial={at({ patterns: { ...played(8).patterns!, turned: true } })} />)
    fireEvent.click(screen.getByRole('button', { name: 'See my results' }))
    expect(screen.getByRole('button', { name: 'What helps' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Keep going/ })).toBeInTheDocument()
  })
})

describe('the reveal and what helps', () => {
  const finished = () => played(60)

  it('says what stands out, this not that, and takes the person’s say', () => {
    const a = finished()
    const v = roundView(a)
    if (v.kind !== 'reveal') throw new Error('expected the reveal')
    render(<AmpConsult initial={at({ patterns: a.patterns })} />)
    const found = v.verdict.findings.find((f) => f.kind === 'cause')!
    expect(screen.getByRole('heading', { level: 2, name: new RegExp(found.name) })).toBeInTheDocument()
    const right = screen.getAllByRole('button', { name: 'Sounds right' })[0]
    fireEvent.click(right)
    expect(right).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(screen.getAllByRole('button', { name: 'Not quite' })[0])
    expect(screen.getByText(/leave it out of your stack/)).toBeInTheDocument()
  })

  it('goes on to what helps, then to what they already take', () => {
    const a = finished()
    render(<AmpConsult initial={at({ patterns: a.patterns })} />)
    fireEvent.click(screen.getByRole('button', { name: 'What helps' }))
    expect(heading()).toHaveTextContent('What helps')
    fireEvent.click(screen.getByRole('button', { name: 'Carry on' }))
    expect(heading()).toHaveTextContent('Taking any supplements already?')
  })
})

describe.each([
  ['standard', false],
  ['comfort', true],
])('the round through axe, %s size', (_name, comfort) => {
  it.each([
    ['a question', () => ({})],
    ['a question with leads', () => ({ patterns: played(12).patterns })],
    ['the turn', () => ({ patterns: { ...played(8).patterns!, turned: false } })],
    ['the reveal', () => ({ patterns: stopRound(played(14)) })],
    ['what helps', () => ({ patterns: toHelps(played(60)) })],
  ] as [string, () => Partial<ConsultAnswers>][])('%s', async (_what, answers) => {
    const { container } = render(<AmpConsult initial={at({ comfort, ...answers() })} />)
    expect(await audit(container)).toEqual([])
  })
})
