import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import axe from 'axe-core'
import { ChangePlanSheet } from '../ChangePlanSheet'
import { RunProgress, RunSheet, RunningCard, readTime } from '../Running'
import { SessionSheet } from '../SessionSheet'
import { Setup } from '../Setup'
import { newPlan, setDone, setRun, setRunResult } from '@/lib/training/edit'
import { RUN_COPY } from '@/lib/training/run-copy'
import { isRun } from '@/lib/training/run'
import type { RunSetup, TrainingPlan, TrainingPrefs } from '@/lib/training/types'

/**
 * Running in the hub, on screen: setting a goal (with the first plan and after
 * it), a race that's too close, changing and stopping it, opening and logging
 * a run, and what they've run so far.
 */

const MON = new Date('2027-01-04T09:00:00Z')
const prefs: TrainingPrefs = { days: [0, 2, 4], minutes: 45, focus: 'muscle', split: 'auto', equipment: 'gym', experience: 'some', avoid: [], activities: [], trainAt: null }
const half: RunSetup = { distance: 'half', targetSec: 6900, raceOn: '2027-04-11', base: '10k', recent: { distance: '10k', sec: 3120 }, days: [1, 3, 6], longDay: 6 }
const running = (over: Partial<RunSetup> = {}): TrainingPlan => setRun(newPlan('u1', prefs, MON), { ...half, ...over }, MON)
const act = () => jest.fn().mockResolvedValue(true)
const pick = (name: string | RegExp) => fireEvent.click(screen.getByRole('radio', { name }))
const type = (label: string | RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })

beforeAll(() => {
  window.scrollTo = jest.fn()
})
beforeEach(() => jest.useFakeTimers({ now: MON, doNotFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'performance', 'queueMicrotask', 'nextTick', 'setImmediate', 'requestAnimationFrame', 'cancelAnimationFrame'] }))
afterEach(() => jest.useRealTimers())

async function clean(node: Element) {
  const r = await axe.run(node, { resultTypes: ['violations'], rules: { 'color-contrast': { enabled: false } } })
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([])
}

describe('setting a running goal', () => {
  const open = (plan = newPlan('u1', prefs, MON), doIt = act()) => {
    render(<RunSheet plan={plan} trainer="Jack" act={doIt} busy={null} error={null} onClose={jest.fn()} />)
    return doIt
  }
  const save = () => document.querySelector<HTMLButtonElement>('[data-run-save]')!

  const more = () => fireEvent.click(screen.getByRole('button', { name: RUN_COPY.moreLabel }))

  it('needs no race: a way to run, how far now, and how often', async () => {
    const doIt = open()
    pick(/^Go further/)
    pick(/^5 km/)
    pick('10 km')
    pick('1 run a week')
    expect(document.querySelector('[data-run-outcome]')).toHaveTextContent('Every fourth week is lighter, and it rolls on until you change it.')
    expect(document.querySelectorAll('[data-run-strip] > span').length).toBeGreaterThanOrEqual(8)
    await clean(document.querySelector('[role="dialog"]')!)
    fireEvent.click(save())
    await waitFor(() => expect(doIt).toHaveBeenCalledTimes(1))
    expect(doIt.mock.calls[0][0].run).toMatchObject({ mode: 'ongoing', aim: 'further', topKm: 10, base: '5k', raceOn: null, targetSec: null })
    expect(doIt.mock.calls[0][0].run.days).toHaveLength(1)
  })

  it('takes the distance, the time, the day and how often, and sends just that', async () => {
    const doIt = open()
    expect(save()).toBeDisabled()
    expect(document.querySelector('[data-run-missing]')).toHaveTextContent('Choose how far you can run now.')
    pick(/^Train for an event/)
    pick('Half marathon')
    pick(/^10 km/)
    pick(/^A time/)
    // A time is asked for, so it's needed, and it says so.
    expect(save()).toBeDisabled()
    expect(document.querySelector('[data-run-missing]')).toHaveTextContent('Add the time you’d like, or choose to finish it.')
    const target = document.querySelector<HTMLElement>('[data-time="target"]')!
    fireEvent.change(within(target).getByLabelText('Hours'), { target: { value: '1' } })
    fireEvent.change(within(target).getByLabelText('Minutes'), { target: { value: '55' } })
    type('Race day', '2027-04-11')
    pick('4 runs a week')
    expect(document.querySelector('[data-run-outcome]')).toHaveTextContent('That’s 14 weeks to Sunday 11 April.')
    fireEvent.click(save())
    await waitFor(() => expect(doIt).toHaveBeenCalledTimes(1))
    const { action, run } = doIt.mock.calls[0][0]
    expect(action).toBe('run')
    expect(run).toMatchObject({ distance: 'half', base: '10k', targetSec: 6900, raceOn: '2027-04-11', recent: null })
    expect(run.days).toHaveLength(4)
    expect(run.days).toContain(run.longDay)
    await clean(document.querySelector('[role="dialog"]')!)
  })

  it('says when a race is too close, the soonest that works, and what there is time for', async () => {
    const doIt = open()
    pick(/^Train for an event/)
    pick('Marathon')
    pick(/^5 km/)
    type('Race day', '2027-03-14')
    const problem = document.querySelector('[data-run-problem="too-soon"]')!
    expect(problem).toHaveTextContent('a marathon needs at least 20 weeks to build up to safely')
    expect(problem).toHaveTextContent(/There’s time for a 10K by then\./)
    expect(save()).toBeDisabled()
    fireEvent.click(within(problem as HTMLElement).getByRole('button', { name: '10K' }))
    expect(document.querySelector('[data-run-problem]')).toBeNull()
    fireEvent.click(save())
    await waitFor(() => expect(doIt.mock.calls[0][0].run).toMatchObject({ distance: '10k', raceOn: '2027-03-14' }))
  })

  it('offers only as many runs as suits where they’re starting', () => {
    open()
    pick(/^10 km/)
    pick('6 runs a week')
    more()
    expect(document.querySelectorAll('[data-run-days] [aria-pressed="true"]')).toHaveLength(6)
    // Six runs and three gym days still leave a day off, until they take it.
    expect(screen.queryByText(RUN_COPY.noRestDay)).toBeNull()
    fireEvent.click(document.querySelector('[data-run-days] [aria-pressed="false"]')!)
    fireEvent.click(within(document.querySelector<HTMLElement>('[data-run-days]')!).getByRole('button', { name: 'Monday' }))
    expect(screen.getByText(RUN_COPY.noRestDay)).toBeInTheDocument()
    pick(/^Not running yet/)
    expect(document.querySelectorAll('[data-run-days] [aria-pressed="true"]')).toHaveLength(3)
    expect(screen.queryByRole('radio', { name: '4 runs a week' })).toBeNull()
  })

  it('says every run is easy around a knee', () => {
    open(newPlan('u1', { ...prefs, avoid: ['knees'] }, MON))
    expect(screen.getByText(/every run is an easy one/)).toBeInTheDocument()
  })

  it('changes the days on the goal they have without asking where they started, and stops only on a yes', async () => {
    const doIt = open(running())
    expect(screen.queryByRole('radiogroup', { name: RUN_COPY.baseLabel })).toBeNull()
    expect(document.querySelector('[data-run-outcome]')).toHaveTextContent('You carry on from week 1 of 14.')
    // A different distance is a new goal: it's asked again.
    pick('10K')
    expect(screen.getByRole('radiogroup', { name: RUN_COPY.baseLabel })).toBeInTheDocument()
    pick('Half marathon')
    pick('2 runs a week')
    fireEvent.click(save())
    await waitFor(() => expect(doIt.mock.calls[0][0].run.days).toHaveLength(2))

    fireEvent.click(document.querySelector('[data-run-stop]')!)
    expect(screen.getByRole('alertdialog')).toHaveTextContent('Your runs come out of the week and everything else stays.')
    expect(doIt).toHaveBeenCalledTimes(1)
    fireEvent.click(document.querySelector('[data-run-stop-yes]')!)
    await waitFor(() => expect(doIt).toHaveBeenLastCalledWith({ action: 'run', run: null }))
  })
})

describe('the first setup', () => {
  const draft = { ...prefs, goals: [], ownDays: false }
  const step = () => document.querySelector('[data-setup]')!.getAttribute('data-setup-step')
  const next = () => fireEvent.click(document.querySelector('[data-setup-next]')!)
  const goal = (name: string) => fireEvent.click(within(document.querySelector<HTMLElement>('[data-goals-picker]')!).getByRole('button', { name: new RegExp(`^${name}`) }))

  it('takes several goals in order, running with no race, and shows the week before anything is built', async () => {
    const build = jest.fn()
    const keep = jest.fn()
    render(<Setup draft={draft} onBuild={build} onDraft={keep} busy={false} error={null} />)
    expect(document.querySelector('[data-setup-next]')).toBeDisabled()
    goal('Get stronger')
    goal('Run more')
    goal('Move better')
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuemax', '4')
    await clean(document.querySelector('[data-setup]')!)
    next()
    expect(step()).toBe('run')
    // Not ready until they say how far they run now.
    expect(document.querySelector('[data-setup-next]')).toBeDisabled()
    pick(/^5 km/)
    next()
    expect(step()).toBe('days')
    next()
    expect(step()).toBe('week')
    const rows = document.querySelectorAll('[data-setup-week] > li')
    expect(rows).toHaveLength(7)
    expect(document.querySelectorAll('[data-setup-week] [data-session-type="strength"]').length).toBeGreaterThanOrEqual(2)
    expect(document.querySelector('[data-setup-week]')).toHaveTextContent('plus 10 of mobility')
    expect(document.querySelector('[data-setup-week]')).toHaveTextContent('Easy run')
    expect(document.querySelector('[data-health-line]')).not.toBeNull()
    await clean(document.querySelector('[data-setup]')!)
    // The health questions come after the week; one tap when none apply.
    fireEvent.click(document.querySelector('[data-build]')!)
    expect(step()).toBe('health')
    expect(build).not.toHaveBeenCalled()
    fireEvent.click(document.querySelector('[data-ready]')!)
    const [sent, run, cleared] = build.mock.calls[0]
    expect(sent.goals).toEqual(['stronger', 'run', 'move'])
    expect(sent.ownDays).toBeUndefined()
    expect(run).toMatchObject({ mode: 'ongoing', aim: 'steady', base: '5k' })
    expect(cleared).toBe(true)
    await waitFor(() => expect(keep).toHaveBeenCalled())
  })

  it('has three screens without running, and builds straight away on the line alone', () => {
    const build = jest.fn()
    render(<Setup draft={{ ...draft, days: [0, 2, 4] }} health="statement" onBuild={build} busy={false} error={null} />)
    fireEvent.click(document.querySelector('[data-goals-none]')!)
    expect(step()).toBe('days')
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuemax', '3')
    next()
    fireEvent.click(document.querySelector('[data-build]')!)
    expect(build).toHaveBeenCalledWith(expect.objectContaining({ goals: [] }), null, false)
  })

  it('moves a session, and takes one out, from the week itself', () => {
    const build = jest.fn()
    render(<Setup draft={{ ...draft, goals: ['stronger'], ownDays: true }} health={null} onBuild={build} busy={false} error={null} />)
    next()
    next()
    const open = (d: number) => fireEvent.click(document.querySelector(`[data-weekday="${d}"] [data-session-type="strength"] button`)!)
    open(0)
    pick('Tuesday')
    expect(document.querySelector('[data-weekday="1"] [data-session-type="strength"]')).not.toBeNull()
    open(4)
    fireEvent.click(document.querySelector('[data-setup-out]')!)
    fireEvent.click(document.querySelector('[data-build]')!)
    expect(build.mock.calls[0][0].days).toEqual([1, 2])
  })

  it('sends someone to their GP when one applies, and saves nothing', () => {
    const build = jest.fn()
    render(<Setup draft={{ ...draft, goals: ['stronger'] }} onBuild={build} busy={false} error={null} />)
    next()
    next()
    fireEvent.click(document.querySelector('[data-build]')!)
    fireEvent.click(document.querySelector('[data-ready-some]')!)
    expect(document.querySelector('[data-gp]')).toHaveTextContent('GP')
    expect(build).not.toHaveBeenCalled()
    fireEvent.click(document.querySelector('[data-gp-cleared]')!)
    expect(build).toHaveBeenCalledTimes(1)
  })

  it('needs no gym days for someone who only runs', () => {
    const build = jest.fn()
    render(<Setup draft={{ ...draft, days: [], goals: ['run'], ownDays: true }} health={null} onBuild={build} busy={false} error={null} />)
    next()
    pick(/^Not running yet/)
    next()
    next()
    fireEvent.click(document.querySelector('[data-build]')!)
    expect(build).toHaveBeenCalledWith(expect.objectContaining({ days: [] }), expect.objectContaining({ base: 'none' }), false)
  })
})

describe('a run', () => {
  const sheet = (plan: TrainingPlan, id: string, doIt = act()) => {
    render(<SessionSheet onMove={() => {}} session={plan.sessions.find((s) => s.id === id)!} plan={plan} prefs={plan.prefs} tutorials={{}} act={doIt} busy={null} onClose={jest.fn()} coaching />)
    return doIt
  }

  it('opens with how to run it and their pace, and logs what it really was', async () => {
    const plan = running()
    const long = plan.sessions.find((s) => isRun(s) && s.run.kind === 'long')!
    const doIt = sheet(plan, long.id)
    expect(document.querySelector('[data-run-body="long"]')).toHaveTextContent('6:20 to 7:10 a km')
    type(/Distance/, '10.5')
    type(/Your time/, '1:99')
    expect(document.querySelector('[data-run-log]')).toBeDisabled()
    type(/Your time/, '1:08:30')
    fireEvent.click(document.querySelector('[data-run-log]')!)
    await waitFor(() => expect(doIt).toHaveBeenCalledWith({ action: 'run-done', sessionId: long.id, km: 10.5, sec: 4110 }))
    fireEvent.click(document.querySelector('[data-lighter-toggle]')!)
    await waitFor(() => expect(doIt).toHaveBeenLastCalledWith({ action: 'lighter', sessionId: long.id, on: true }))
    await clean(document.querySelector('[role="dialog"]')!)
  })

  it('says what they ran once it’s done, and that it can’t be moved then', () => {
    let plan = running()
    const run = plan.sessions.find(isRun)!
    plan = setRunResult(plan, run.id, 5, 1500, MON)
    sheet(plan, run.id)
    expect(document.querySelector('[data-run-result="done"]')).toHaveTextContent('You ran 5 km in 25:00 (5:00 a km).')
    expect(document.querySelector('[data-session-actions]')).toBeNull()
  })

  it('can’t take out a run day below the fewest the plan works with', () => {
    const plan = running({ days: [6] })
    sheet(plan, plan.sessions.find(isRun)!.id)
    expect(document.querySelector('[data-session-actions]')).not.toBeNull()
    expect(document.querySelector('[data-remove-session]')).toBeNull()
  })

  it.each([
    ['28:30', 1710],
    ['1:05:00', 3900],
    ['45', 2700],
    ['1.05.00', 3900],
    ['', null],
    ['fast', null],
    ['12:75', null],
  ])('reads "%s" as a time', (v, sec) => expect(readTime(v)).toBe(sec))
})

describe('the card, the progress and the rest of the plan', () => {
  it('says the goal, the week and the day, with every week in words', async () => {
    const { container } = render(<RunningCard plan={running()} act={act()} busy={null} onSet={jest.fn()} />)
    expect(container).toHaveTextContent('Running, week 1 of 14')
    expect(container).toHaveTextContent('Half marathon in 1:55:00')
    expect(container).toHaveTextContent('Race day: Sunday 11 April')
    fireEvent.click(screen.getByRole('button', { name: 'See every week' }))
    expect(container.querySelectorAll('[data-run-weeks] > li')).toHaveLength(14)
    expect(container.querySelector('[data-run-paces="recent"]')).toHaveTextContent('Goal pace')
    await clean(container)
  })

  it('has no end without a race: what’s getting better, and a run of their own added', async () => {
    const plan = running({ mode: 'ongoing', aim: 'both', topKm: 16, raceOn: null, targetSec: null })
    const doIt = act()
    const { container } = render(<RunningCard plan={{ ...plan, runLog: [{ on: '2027-01-02', km: 5, sec: 1500, kind: 'easy', session: 'own-1' }] }} act={doIt} busy={null} onSet={jest.fn()} />)
    expect(container).toHaveTextContent('Quicker and further, up to 16 km')
    expect(container).toHaveTextContent('Every fourth week is lighter')
    expect(container).not.toHaveTextContent(/week \d+ of/i)
    expect(container.querySelector('[data-run-now="both"]')).toHaveTextContent('Longest run5 km')
    expect(container.querySelector('[data-run-now="both"]')).toHaveTextContent('25:00')
    await clean(container)
    fireEvent.click(container.querySelector('[data-run-own]')!)
    type(/Distance/, '6.5')
    fireEvent.click(document.querySelector('[data-run-own-save]')!)
    await waitFor(() => expect(doIt).toHaveBeenCalledWith({ action: 'log-run', on: '2027-01-04', km: 6.5, sec: null }))
  })

  it('says well done with their time, once', async () => {
    const plan = running()
    const doIt = act()
    render(<RunningCard plan={{ ...plan, run: { ...plan.run!, done: { on: '2027-04-11', sec: 6852 } } }} act={doIt} busy={null} onSet={jest.fn()} />)
    expect(document.querySelector('[data-running="finished"]')).toHaveTextContent('Half marathon done')
    expect(document.querySelector('[data-running="finished"]')).toHaveTextContent('in 1:54:12.')
    fireEvent.click(document.querySelector('[data-run-close]')!)
    await waitFor(() => expect(doIt).toHaveBeenCalledWith({ action: 'run', run: null }))
  })

  it('shows what they ran against the plan, and nothing at all for someone who doesn’t run', async () => {
    let plan = running()
    plan = setDone(plan, plan.sessions.find(isRun)!.id, true, MON)
    const { container, unmount } = render(<RunProgress plan={plan} />)
    expect(container.querySelector('[data-milestone="first"]')).toHaveAttribute('data-milestone-done', 'true')
    expect(container.querySelectorAll('[data-run-chart] .sr-only li')).toHaveLength(14)
    await clean(container)
    unmount()
    expect(render(<RunProgress plan={newPlan('u1', prefs, MON)} />).container).toBeEmptyDOMElement()
  })

  it('doesn’t offer runs and jogs as extras while a running plan is on', () => {
    render(<ChangePlanSheet plan={running()} act={act()} busy={null} error={null} onClose={jest.fn()} />)
    const kinds = within(screen.getByLabelText('Activity')).getAllByRole('option').map((o) => o.getAttribute('value'))
    expect(kinds).toContain('walk')
    expect(kinds).not.toContain('run')
    expect(kinds).not.toContain('jog')
  })
})

