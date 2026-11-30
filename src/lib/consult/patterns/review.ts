/**
 * The pattern library as a page to review: how the engine decides and how it
 * does with simulated people, every lookalike pair and what splits it, every
 * pattern's signature, every trait, habit, signpost and source. Built from the
 * library itself, so what's reviewed is exactly what the engine will use.
 * `scripts/consult-pattern-review.ts` writes it out.
 *
 * Pure: returns HTML.
 */

import type { NeedId } from '../knowledge'
import { AREAS, HABITS, SIGNPOSTS, SOURCES } from './sources'
import { TRAITS, TRAIT_BY_ID } from './traits'
import { PATTERNS, PATTERN_BY_ID } from './patterns'
import { COMPLAINTS } from './complaints'
import { checkLibrary, checkQuestions } from './check'
import { QUESTIONS, type Evidence, type QuestionDef } from './questions'
import type { Cue, PatternDef, PatternKind, TraitDef } from './types'
import { ALWAYS_ASK, CAREFUL, CHANCE, LIMITS } from './engine'
import type { Scorecard } from './simulate'

/** The stack's needs, as a founder would say them. */
const NEED_LABEL: Record<NeedId, string> = {
  protein: 'Protein',
  strength: 'Strength',
  recovery: 'Recovery',
  hydration: 'Hydration',
  joints: 'Joints',
  collagen: 'Collagen',
  'low-sun': 'Vitamin D (low sun)',
  omega: 'Omega-3',
  sleep: 'Sleep',
  stress: 'Stress',
  energy: 'Energy',
  focus: 'Focus',
  basics: 'Daily basics',
  'b12-iron': 'B12 and iron',
  gut: 'Gut',
  immunity: 'Winter support',
}

const KIND_LABEL: Record<PatternKind, string> = { cause: 'Cause', signpost: 'Signpost only', reassurance: 'Nothing to fix' }

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const trait = (id: string) => (TRAIT_BY_ID as Record<string, TraitDef>)[id]
const pattern = (id: string) => (PATTERN_BY_ID as Record<string, PatternDef>)[id]
const source = (id: string) => SOURCES.find((s) => s.id === id)

function cue(c: Cue): string {
  const t = trait(c.trait)
  return `<span class="cue ${c.high ? 'yes' : 'no'}" title="${esc(t?.means ?? '')}"><b>${c.high ? 'Yes' : 'No'}</b> ${esc(t?.label ?? c.trait)}</span>`
}

function cues(list: Cue[] | undefined): string {
  return list && list.length ? list.map(cue).join('') : '<span class="none">None</span>'
}

function sourceLink(id: string): string {
  const s = source(id)
  if (!s) return esc(id)
  return s.url ? `<a href="${esc(s.url)}">${esc(s.label)}</a>` : esc(s.label)
}

const ASK_IF: Record<string, string> = { trains: 'Only if they train', 'female-under-55': 'Women under 55', 'female-40-plus': 'Women 40 and over' }

function moves(e: Evidence): string {
  const t = trait(e.trait)
  return `<span class="cue ${e.high ? 'yes' : 'no'}" title="${esc(t?.means ?? '')}">${e.high ? '↑' : '↓'} ${esc(t?.label ?? e.trait)} <span class="w">${'●'.repeat(e.w)}</span></span>`
}

function questionCard(q: QuestionDef): string {
  const flags = [
    `<span class="tag q-${q.kind}">${q.kind === 'direct' ? 'Direct' : q.kind === 'indirect' ? 'Indirect' : 'Flipped'}</span>`,
    (ALWAYS_ASK as readonly string[]).includes(q.id) ? '<span class="tag fix">Every consult</span>' : '',
    q.sensitive ? '<span class="tag sens">Asked gently</span>' : '',
    q.askIf ? `<span class="tag">${esc(ASK_IF[q.askIf] ?? q.askIf)}</span>` : '',
    q.splits?.length ? `<span class="tag new">Splits lookalikes</span>` : '',
  ].join('')
  const rows = q.options.map((o) => `<tr><td>${esc(o.label)}</td><td>${o.evidence.length ? o.evidence.map(moves).join(' ') : '<span class="none">No change</span>'}</td></tr>`).join('')
  return `<article class="question" id="q-${q.id}">
    <div class="qflags">${flags}</div>
    <p class="qtext">${esc(q.text)}</p>
    ${q.hint ? `<p class="qhint">${esc(q.hint)}</p>` : ''}
    <table><tbody>${rows}</tbody></table>
  </article>`
}

function patternCard(p: PatternDef): string {
  const needs = Object.entries(p.needs).filter(([, w]) => (w ?? 0) > 0) as [NeedId, number][]
  const habits = p.habits.map((id) => {
    const h = HABITS.find((x) => x.id === id)
    return h ? `<li>${esc(h.text)}${h.status === 'proposed' ? ' <span class="tag new">New: needs approval</span>' : ''}</li>` : `<li>${esc(id)}</li>`
  })
  const signposts = (p.signposts ?? []).map((id) => `<li>${esc(SIGNPOSTS.find((s) => s.id === id)?.text ?? id)}</li>`)
  return `<article class="pattern" id="p-${p.id}">
    <header><h3>${esc(p.name)}</h3><span class="tag kind-${p.kind}">${KIND_LABEL[p.kind]}</span></header>
    <p class="line">${esc(p.line)}</p>
    <p class="for">Could be behind: ${p.complaints.map((c) => esc(COMPLAINTS.find((x) => x.id === c)?.label ?? c)).join(' · ')}</p>
    <dl>
      <dt>Must have</dt><dd>${cues(p.must)}</dd>
      ${p.mustAny?.length ? `<dt>And one of</dt><dd>${cues(p.mustAny)}</dd>` : ''}
      <dt>Backed by</dt><dd>${cues(p.backedBy)}</dd>
      <dt>Ruled out by</dt><dd>${cues(p.ruledOutBy)}</dd>
    </dl>
    <div class="acts">
      ${habits.length ? `<div><h4>What helps first</h4><ul>${habits.join('')}</ul></div>` : ''}
      ${needs.length ? `<div><h4>In the stack</h4><p>${needs.map(([n, w]) => `${esc(NEED_LABEL[n])} <span class="w">${'●'.repeat(w)}</span>`).join('<br>')}</p></div>` : `<div><h4>In the stack</h4><p class="none">Nothing. ${p.kind === 'signpost' ? 'Signposted, never sold on.' : 'Nothing to fix.'}</p></div>`}
      ${signposts.length ? `<div><h4>Signpost</h4><ul>${signposts.join('')}</ul></div>` : ''}
    </div>
    ${p.feeds?.length ? `<p class="feeds">Tends to lead to: ${p.feeds.map((f) => `<a href="#p-${f}">${esc(pattern(f)?.name ?? f)}</a>`).join(', ')}</p>` : ''}
    <p class="basis">Rests on: ${p.basis.map(sourceLink).join('; ')}</p>
  </article>`
}

const pct = (n: number) => `${Math.round(n * 100)}%`

function engineSection(card: Scorecard | undefined): string {
  const tiles = card
    ? `<div class="stats">
      <div class="stat"><b>${pct(card.planted.found)}</b><span>planted patterns found</span></div>
      <div class="stat"><b>${pct(card.planted.seen)}</b><span>found or flagged to settle</span></div>
      <div class="stat"><b>${pct(card.healthy.anyFinding)}</b><span>nothing going on: anything found</span></div>
      <div class="stat"><b>${pct(card.yesSayer.anyFinding)}</b><span>agrees with everything: anything found</span></div>
      <div class="stat"><b>${pct(card.random.anyFinding)}</b><span>taps at random: anything found</span></div>
      <div class="stat"><b>${card.planted.medianQuestions}</b><span>questions, typically</span></div>
    </div>
    <p class="lead">From ${card.people.perPattern} simulated people per pattern and ${card.people.others} of each other kind. Each answers honestly, except 1 answer in 10 picked at random; a planted pattern has its must-haves and about 7 in 10 of its backing. "Flagged" means it's shown as worth checking, with up to three questions to settle it. Real people also bring their goals, which phase 4 uses to point the first questions.</p>
    <h3>If they stop early</h3>
    <p class="lead">"See my results" is there from question ${LIMITS.resultsFrom}. What someone with a planted pattern would have been shown by then:</p>
    <div class="tw"><table><thead><tr><th>Stopping at</th><th>Found</th><th>Found or flagged</th></tr></thead><tbody>${card.stoppingAt
      .map((e) => `<tr><td>${e.answers} questions</td><td><span class="bar"><span style="width:${Math.round(e.found * 100)}%"></span></span> ${pct(e.found)}</td><td>${pct(e.seen)}</td></tr>`)
      .join('')}<tr><td>The full consult (typically ${card.planted.medianQuestions})</td><td><span class="bar"><span style="width:${Math.round(card.planted.found * 100)}%"></span></span> ${pct(card.planted.found)}</td><td>${pct(card.planted.seen)}</td></tr></tbody></table></div>
    <h3>Pattern by pattern</h3>
    <div class="tw"><table><thead><tr><th>Pattern</th><th>Found</th><th>Flagged</th><th>Questions</th></tr></thead><tbody>${card.perPattern
      .map((r) => `<tr><td><a href="#p-${r.id}">${esc(r.name)}</a></td><td><span class="bar"><span style="width:${Math.round(r.found * 100)}%"></span></span> ${pct(r.found)}</td><td>${pct(r.flagged)}</td><td>${r.avgQuestions.toFixed(0)}</td></tr>`)
      .join('')}</tbody></table></div>`
    : ''
  return `<section class="block" id="engine">
    <span class="eyebrow">How Amp decides</span>
    <h2>Like “guess what I'm thinking”, built for health</h2>
    <p class="lead">Every question is the one expected to narrow things down the most for this person, the way a good guessing game works. Two things differ: nobody has exactly one answer (each pattern has its own chance, and "nothing stands out" is a proper ending), and answers aren't facts, so no single answer rules anything in or out.</p>
    <ol class="steps">
      <li><b>Starts gently.</b> ${LIMITS.gentleFirst} easy questions, each chosen by what it would tell Amp, then a mood check that every consult gets, so it's in before "See my results".</li>
      <li><b>Follows the answers.</b> Each pattern's chance moves with every answer. The next question is whichever would narrow things most: settling a pattern that's nearly there, telling two lookalikes apart, or taking a first look at a pattern nobody has asked about.</li>
      <li><b>Calls a pattern only when it stands up.</b> A chance of at least ${Math.round(CHANCE.likely * 100)}%, every must-have clearly there on separate answers and not contradicted, and for a cause, two areas of life or two kinds of question. Anything worth checking but not there yet is shown as such, with up to three questions to settle it.</li>
      <li><b>Stops when more wouldn't change the picture.</b> Never before ${LIMITS.minAnswers} questions or after ${LIMITS.maxAnswers}. The progress bar fills as Amp gets surer and never goes backwards.</li>
    </ol>
    <h3>Guards against answers that don't mean much</h3>
    <ul class="guards">
      <li><b>Chance is built in.</b> On a question where most options lean one way, picking one of them says less. Tapping the busiest-sounding option every time adds up to little.</li>
      <li><b>Agreeing with everything.</b> Someone who says “Me” to nearly every statement has those plain “Me”s shown but not relied on.</li>
      <li><b>Answers that don't hang together.</b> As a picture forms, an honest person's next answer gets easier to predict, even with several things going on. The less someone's answers hang together, the higher the bar; if after ${CAREFUL.from} answers they're no more predictable than tapping at random, Amp calls nothing, says so plainly, and wraps up.</li>
    </ul>
    ${tiles}
  </section>`
}

export function buildPatternReview(card?: Scorecard): string {
  const problems = [...checkLibrary(), ...checkQuestions()]
  const questions = QUESTIONS as QuestionDef[]
  const kindCount = (k: QuestionDef['kind']) => questions.filter((q) => q.kind === k).length
  const patterns = PATTERNS as PatternDef[]
  const traits = TRAITS as readonly TraitDef[]
  const pairs = COMPLAINTS.reduce((n, c) => n + c.pairs.length, 0)
  const proposed = HABITS.filter((h) => h.status === 'proposed').length
  const byKind = (k: PatternKind) => patterns.filter((p) => p.kind === k)

  const lookalikes = COMPLAINTS.map((c) => {
    const members = patterns.filter((p) => p.complaints.includes(c.id))
    const pairRows = c.pairs.map((pair) => {
      const a = pattern(pair.a)
      const b = pattern(pair.b)
      const rows = pair.tells.map((t) => `<tr><td>${esc(trait(t.trait)?.label ?? t.trait)}</td><td>${t.high ? 'Yes' : 'No'}</td><td class="pt">→ ${esc(pattern(t.points)?.name ?? t.points)}</td></tr>`).join('')
      return `<div class="pair"><h4>${esc(a?.name ?? pair.a)} <span class="vs">or</span> ${esc(b?.name ?? pair.b)}</h4><table><thead><tr><th>If this…</th><th>is</th><th>it points to</th></tr></thead><tbody>${rows}</tbody></table></div>`
    }).join('')
    return `<section class="complaint" id="c-${c.id}">
      <h3>${esc(c.label)}</h3>
      <p class="members">Could be: ${members.map((p) => `<a href="#p-${p.id}" class="chip kind-${p.kind}">${esc(p.name)}</a>`).join('')}</p>
      <div class="pairs">${pairRows || '<p class="none">No close pairs.</p>'}</div>
    </section>`
  }).join('')

  const traitTables = AREAS.map((a) => {
    const rows = traits.filter((t) => t.area === a.id).map((t) => `<tr><td><b>${esc(t.label)}</b></td><td>${esc(t.means)}</td><td>${t.source === 'measured' ? `Measured from ${esc(t.measuredFrom ?? '')}` : 'Asked'}</td><td>${t.fixes ? '<span class="tag fix">What fixes it</span>' : ''}${t.sensitive ? '<span class="tag sens">Asked gently</span>' : ''}</td></tr>`).join('')
    return `<h3>${esc(a.label)} <span class="covers">${esc(a.covers)}</span></h3><div class="tw"><table><thead><tr><th>Trait</th><th>What it means</th><th>How Amp knows</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>`
  }).join('')

  return `<title>Amp's Pattern Library</title>
<meta name="claude:viewport-fit-sides" content="cover">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Space+Grotesk:wght@500;600;700&display=swap">
<style>
:root { --bg:#f5f6f7; --surface:#fff; --ink:#0e1114; --ink-2:#444c55; --ink-3:#626a74; --line:#dfe3e7; --accent:#00738d; --accent-soft:rgba(0,115,141,.09); --good:#17784f; --good-soft:rgba(23,120,79,.1); --bad:#a3323c; --bad-soft:rgba(163,50,60,.08); --warn:#8a5800; --warn-soft:rgba(138,88,0,.1); --violet:#5a4bb5; --violet-soft:rgba(90,75,181,.1); --display:'Space Grotesk','Inter',system-ui,sans-serif; --body:'Inter',system-ui,sans-serif; }
@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) { --bg:#0b0c0d; --surface:#141618; --ink:#f2f4f6; --ink-2:#b5bcc4; --ink-3:#959ca5; --line:#262a2e; --accent:#3fdcff; --accent-soft:rgba(63,220,255,.1); --good:#3ddc97; --good-soft:rgba(61,220,151,.1); --bad:#ff8891; --bad-soft:rgba(255,136,145,.1); --warn:#ffc857; --warn-soft:rgba(255,200,87,.1); --violet:#b3a8ff; --violet-soft:rgba(179,168,255,.12); color-scheme:dark; } }
:root[data-theme="dark"] { --bg:#0b0c0d; --surface:#141618; --ink:#f2f4f6; --ink-2:#b5bcc4; --ink-3:#959ca5; --line:#262a2e; --accent:#3fdcff; --accent-soft:rgba(63,220,255,.1); --good:#3ddc97; --good-soft:rgba(61,220,151,.1); --bad:#ff8891; --bad-soft:rgba(255,136,145,.1); --warn:#ffc857; --warn-soft:rgba(255,200,87,.1); --violet:#b3a8ff; --violet-soft:rgba(179,168,255,.12); color-scheme:dark; }
* { box-sizing:border-box; }
body { background:var(--bg); color:var(--ink); font-family:var(--body); font-size:15px; line-height:1.55; margin:0; }
.wrap { max-width:68rem; margin:0 auto; padding-left:max(16px, env(safe-area-inset-left, 0px)); padding-right:max(16px, env(safe-area-inset-right, 0px)); padding-block:2.5rem 4rem; display:grid; gap:2.5rem; }
h1,h2,h3,h4 { font-family:var(--display); letter-spacing:-.02em; margin:0; text-wrap:balance; }
h1 { font-size:clamp(1.9rem,4.5vw,2.6rem); line-height:1.05; } h2 { font-size:1.5rem; } h3 { font-size:1.15rem; } h4 { font-size:.95rem; }
p { margin:0; } a { color:var(--accent); text-underline-offset:.2em; }
.eyebrow { font-family:var(--display); font-size:.75rem; font-weight:600; letter-spacing:.14em; text-transform:uppercase; color:var(--accent); }
.intro { display:grid; gap:.9rem; } .intro p { color:var(--ink-2); max-width:44rem; }
.stats { display:flex; flex-wrap:wrap; gap:.6rem; }
.stat { background:var(--surface); border:1px solid var(--line); border-radius:12px; padding:.6rem .9rem; display:grid; }
.stat b { font-family:var(--display); font-size:1.5rem; line-height:1.1; font-variant-numeric:tabular-nums; } .stat span { font-size:.8rem; color:var(--ink-3); }
.ok { display:inline-flex; gap:.5rem; align-items:center; width:fit-content; padding:.35rem .75rem; border-radius:999px; font-weight:600; font-size:.88rem; background:var(--good-soft); color:var(--good); }
.ok.bad { background:var(--bad-soft); color:var(--bad); }
nav { display:flex; flex-wrap:wrap; gap:.5rem; } nav a { font-size:.88rem; padding:.3rem .7rem; border:1px solid var(--line); border-radius:999px; text-decoration:none; color:var(--ink); background:var(--surface); }
section.block { display:grid; gap:1.1rem; } .lead { color:var(--ink-2); max-width:44rem; }
.complaint { background:var(--surface); border:1px solid var(--line); border-radius:14px; padding:1.1rem; display:grid; gap:.8rem; }
.members { display:flex; flex-wrap:wrap; gap:.35rem; align-items:center; color:var(--ink-3); font-size:.85rem; }
.chip { font-size:.8rem; padding:.15rem .6rem; border-radius:999px; text-decoration:none; background:var(--accent-soft); color:var(--accent); }
.chip.kind-signpost { background:var(--warn-soft); color:var(--warn); } .chip.kind-reassurance { background:var(--good-soft); color:var(--good); }
.pairs { display:grid; grid-template-columns:repeat(auto-fill,minmax(19rem,1fr)); gap:.8rem; }
.pair { border:1px solid var(--line); border-radius:10px; padding:.75rem; display:grid; gap:.5rem; min-width:0; }
.vs { color:var(--ink-3); font-weight:500; }
table { border-collapse:collapse; width:100%; font-size:.85rem; } th,td { text-align:left; padding:.35rem .45rem; border-bottom:1px solid var(--line); vertical-align:top; }
th { font-size:.72rem; letter-spacing:.06em; text-transform:uppercase; color:var(--ink-3); font-weight:600; } tr:last-child td { border-bottom:0; } td.pt { color:var(--accent); font-weight:600; }
.patterns { display:grid; grid-template-columns:repeat(auto-fill,minmax(21rem,1fr)); gap:.9rem; }
.pattern { background:var(--surface); border:1px solid var(--line); border-radius:14px; padding:1rem 1.1rem; display:grid; gap:.6rem; align-content:start; min-width:0; }
.pattern header { display:flex; justify-content:space-between; gap:.5rem; align-items:baseline; }
.line { color:var(--ink-2); } .for { font-size:.8rem; color:var(--ink-3); }
dl { display:grid; grid-template-columns:6.5rem 1fr; gap:.4rem .6rem; margin:0; } dt { font-size:.72rem; letter-spacing:.06em; text-transform:uppercase; color:var(--ink-3); font-weight:600; padding-top:.2rem; } dd { margin:0; display:flex; flex-wrap:wrap; gap:.3rem; min-width:0; }
.cue { font-size:.78rem; padding:.1rem .5rem; border-radius:999px; line-height:1.45; } .cue b { font-weight:700; margin-right:.15rem; }
.cue.yes { background:var(--accent-soft); color:var(--accent); } .cue.no { background:var(--violet-soft); color:var(--violet); }
.none { color:var(--ink-3); font-size:.85rem; }
.acts { display:grid; grid-template-columns:repeat(auto-fit,minmax(9rem,1fr)); gap:.7rem; border-top:1px solid var(--line); padding-top:.6rem; }
.acts ul { margin:.25rem 0 0; padding-left:1rem; font-size:.85rem; color:var(--ink-2); display:grid; gap:.2rem; } .acts p { font-size:.85rem; color:var(--ink-2); margin-top:.25rem; }
.w { color:var(--accent); letter-spacing:.05em; font-size:.7rem; }
.feeds, .basis { font-size:.8rem; color:var(--ink-3); }
.tag { font-size:.72rem; font-weight:600; padding:.1rem .5rem; border-radius:999px; white-space:nowrap; margin-left:.25rem; }
.tag.kind-cause { background:var(--accent-soft); color:var(--accent); } .tag.kind-signpost { background:var(--warn-soft); color:var(--warn); } .tag.kind-reassurance { background:var(--good-soft); color:var(--good); }
.tag.new { background:var(--warn-soft); color:var(--warn); } .tag.fix { background:var(--accent-soft); color:var(--accent); } .tag.sens { background:var(--violet-soft); color:var(--violet); }
.questions { display:grid; grid-template-columns:repeat(auto-fill,minmax(20rem,1fr)); gap:.8rem; }
.question { background:var(--surface); border:1px solid var(--line); border-radius:12px; padding:.85rem .95rem; display:grid; gap:.45rem; align-content:start; min-width:0; }
.qflags { display:flex; flex-wrap:wrap; gap:.25rem; } .qflags .tag { margin-left:0; }
.qtext { font-family:var(--display); font-weight:600; font-size:1rem; line-height:1.35; } .qhint { font-size:.82rem; color:var(--ink-3); }
.question td:first-child { width:42%; color:var(--ink); } .question td { font-size:.82rem; } .question td .cue { display:inline-block; margin:0 .15rem .2rem 0; }
.tag.q-direct { background:var(--line); color:var(--ink-2); } .tag.q-indirect { background:var(--accent-soft); color:var(--accent); } .tag.q-flipped { background:var(--violet-soft); color:var(--violet); }
.tw { overflow-x:auto; background:var(--surface); border:1px solid var(--line); border-radius:12px; } .tw table { min-width:36rem; } .tw td, .tw th { padding:.5rem .7rem; }
.covers { font-family:var(--body); font-weight:400; font-size:.85rem; color:var(--ink-3); letter-spacing:0; }
.list { display:grid; gap:.5rem; } .item { background:var(--surface); border:1px solid var(--line); border-radius:10px; padding:.65rem .85rem; display:grid; gap:.2rem; font-size:.9rem; } .item small { color:var(--ink-3); }
ol.problems { color:var(--bad); }
.steps, .guards { margin:0; padding-left:1.2rem; display:grid; gap:.5rem; max-width:48rem; color:var(--ink-2); } .steps b, .guards b { color:var(--ink); }
.bar { display:inline-block; width:5rem; height:.45rem; border-radius:999px; background:var(--line); vertical-align:middle; margin-right:.4rem; overflow:hidden; } .bar span { display:block; height:100%; background:var(--accent); }
</style>
<div class="wrap">
  <header class="intro">
    <span class="eyebrow">Amp's pattern engine · phases 1 to 3 · for your review</span>
    <h1>Amp's pattern library</h1>
    <p>How the new engine decides, how it does with simulated people, and everything it reasons with: the questions, the traits they measure, the patterns those form, the lookalikes and exactly what tells each pair apart, plus the habits, signposts and sources behind them. This page is built from the code itself, so it's exactly what the engine will use. Comment on anything you'd change, and I'll update the library and republish.</p>
    <div class="stats">
      <div class="stat"><b>${questions.length}</b><span>questions</span></div>
      <div class="stat"><b>${AREAS.length}</b><span>areas of life</span></div>
      <div class="stat"><b>${traits.length}</b><span>traits</span></div>
      <div class="stat"><b>${patterns.length}</b><span>patterns</span></div>
      <div class="stat"><b>${COMPLAINTS.length}</b><span>complaints</span></div>
      <div class="stat"><b>${pairs}</b><span>lookalike pairs</span></div>
      <div class="stat"><b>${proposed}</b><span>new habits to approve</span></div>
    </div>
    ${problems.length ? `<span class="ok bad">${problems.length} problems to fix</span><ol class="problems">${problems.map((p) => `<li>${esc(p)}</li>`).join('')}</ol>` : '<span class="ok">✓ Every rule passes: each finding needs 3+ traits, causes look at 2+ areas of life, every lookalike pair has 3+ tells that can\'t back the other side and a question for each, every asked trait is built from 2+ questions and can move both ways, signposts never sell, and no claim words, exclamation marks or gimmicks anywhere</span>'}
    <nav><a href="#engine">How Amp decides</a><a href="#questions">Questions</a><a href="#lookalikes">Lookalikes</a><a href="#patterns">Patterns</a><a href="#traits">Traits</a><a href="#habits">Habits</a><a href="#signposts">Signposts</a><a href="#sources">Sources</a></nav>
  </header>

  ${engineSection(card)}

  <section class="block" id="questions">
    <span class="eyebrow">Questions</span>
    <h2>${questions.length} questions: ${kindCount('direct')} direct, ${kindCount('indirect')} indirect, ${kindCount('flipped')} flipped</h2>
    <p class="lead">Each answer moves one or more traits: <b>↑</b> towards the trait being there, <b>↓</b> away from it, with dots for how telling it is (● a hint, ●● a clear sign, ●●● about as telling as one answer gets). Statements are answered Me, Sometimes or Not me. Flipped ones are worded so "Me" points away from a problem. Apart from ${ALWAYS_ASK.length === 1 ? 'the mood check' : 'the checks'} every consult gets, each question is chosen one at a time, by whatever would narrow things down the most for that person.</p>
    ${AREAS.map((a) => {
      const qs = questions.filter((q) => q.area === a.id)
      return qs.length ? `<h3>${esc(a.label)} <span class="covers">${qs.length} questions</span></h3><div class="questions">${qs.map(questionCard).join('')}</div>` : ''
    }).join('')}
  </section>

  <section class="block" id="lookalikes">
    <span class="eyebrow">Lookalikes</span>
    <h2>What people feel, what could be behind it, and what tells them apart</h2>
    <p class="lead">Each complaint lists every pattern that could explain it. The pairs that look most alike have tells: when both are leading, Amp asks about exactly these, and the final verdict says why it's one and not the other.</p>
    ${lookalikes}
  </section>

  <section class="block" id="patterns">
    <span class="eyebrow">Patterns</span>
    <h2>${patterns.length} patterns and their signatures</h2>
    <p class="lead"><b>Yes</b> means the trait is there; <b>No</b> means it clearly isn't. A finding needs everything under "Must have", one of "And one of", and builds with each "Backed by". Any "Ruled out by" makes it unlikely.</p>
    <h3>Causes Amp can act on (${byKind('cause').length})</h3>
    <div class="patterns">${byKind('cause').map(patternCard).join('')}</div>
    <h3>Signposts only: a professional or a test can tell (${byKind('signpost').length})</h3>
    <div class="patterns">${byKind('signpost').map(patternCard).join('')}</div>
    <h3>Nothing to fix (${byKind('reassurance').length})</h3>
    <div class="patterns">${byKind('reassurance').map(patternCard).join('')}</div>
  </section>

  <section class="block" id="traits">
    <span class="eyebrow">Traits</span>
    <h2>${traits.length} traits across ${AREAS.length} areas</h2>
    <p class="lead">What Amp is really measuring. "Asked" traits build up from several questions (written in phase 2); "measured" ones come straight from answers the consult already collects. "What fixes it" traits are the strongest tell-apart evidence there is.</p>
    ${traitTables}
  </section>

  <section class="block" id="habits">
    <span class="eyebrow">Habits</span>
    <h2>What helps first</h2>
    <p class="lead">Live habits are already approved in the consult. New ones need your approval before a customer sees them.</p>
    <div class="list">${HABITS.map((h) => `<div class="item"><span>${esc(h.text)}${h.status === 'proposed' ? ' <span class="tag new">New: needs approval</span>' : ' <span class="tag kind-reassurance">Live</span>'}</span><small>${sourceLink(h.source)}</small></div>`).join('')}</div>
  </section>

  <section class="block" id="signposts">
    <span class="eyebrow">Signposts</span>
    <h2>Professional help, shown before anything else</h2>
    <div class="list">${SIGNPOSTS.map((s) => `<div class="item"><span>${esc(s.text)}</span><small>When: ${esc(s.when)} · ${sourceLink(s.source)}</small></div>`).join('')}</div>
  </section>

  <section class="block" id="sources">
    <span class="eyebrow">Sources</span>
    <h2>The guidance it rests on</h2>
    <div class="list">${SOURCES.map((s) => `<div class="item">${sourceLink(s.id)}</div>`).join('')}</div>
  </section>
</div>`
}
