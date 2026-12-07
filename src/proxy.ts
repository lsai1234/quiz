import { CONSULT_ARM_COOKIE, parseConsultArm } from '@/lib/experiments/consult'
import { EMAIL_GATE_COOKIE, parseEmailGateGroup } from '@/lib/experiments/email-gate'
import { NextResponse, type NextRequest } from 'next/server'
import {
  ARM_COOKIE, BUCKET_COOKIE, mintBucket, parseArm, parseBucket,
} from '@/lib/experiments/assignment'

/**
 * Two things that have to happen before a page renders, and cannot happen
 * inside it: capturing a partner's referral code, and giving the visitor a
 * stable bucket number for the quiz experiment.
 *
 * (Renamed from `middleware.ts`: the middleware file convention is deprecated
 * in Next 16 and this is the same thing under its new name. Proxy now defaults
 * to the Node.js runtime.)
 *
 * ── Referral capture ────────────────────────────────────────────────────────
 * A partner posts one link. Nobody who follows it should have to remember a
 * code and type it back in at checkout three screens later — that gap is where
 * the attribution goes missing, and a partner who brought the customer in but
 * earns nothing has a real complaint.
 *
 * Deliberately a cookie and not a session: the visitor is usually a guest with
 * no account yet, and the whole point is that it survives them browsing, going
 * away and coming back. Thirty days matches the ordinary affiliate window.
 *
 * A code TYPED at checkout always wins over this — the cookie is a fallback for
 * someone who never typed anything, not an override. That is enforced in the
 * checkout paths, which read the typed value first.
 *
 * The value is stored raw and validated at checkout, never here. Proxy runs
 * with no database, and a cookie that has been through `redeemPartnerCode`
 * would go stale the moment the code was paused anyway.
 *
 * ── Quiz bucket ─────────────────────────────────────────────────────────────
 * A single integer 0–99, minted once and then left alone. This file knows
 * NOTHING about the quiz experiment — not whether it is running, not the split.
 * It hands out an anonymous number and stops. The decision lives in
 * `lib/experiments/assignment.ts`, where the settings are readable, which is
 * what lets the bucket be minted for everyone and stay completely inert while
 * the experiment is off.
 *
 * `?quizArm=v2` pins an arm outright, for QA and founder review.
 */
export const REFERRAL_COOKIE = 'partner_ref'
const THIRTY_DAYS_SECONDS = 30 * 24 * 60 * 60
const NINETY_DAYS_SECONDS = 90 * 24 * 60 * 60

/** Codes are `[A-Z0-9-]` after normalising; anything else is not one of ours. */
const PLAUSIBLE = /^[A-Za-z0-9-]{2,32}$/

/**
 * ── The quiz moved to /quiz ─────────────────────────────────────────────────
 * The main address is the shop now. Links already out in the world that came
 * to `/` for the quiz still carry something only the quiz reads: a partner's
 * `?ref=`, the hub's `?then=hub`, a pinned arm, a test view. Those are sent on
 * to `/quiz` with everything they carried; a plain `/` is the shop. A code on
 * a shop link is `/shop?ref=…`, which stays in the shop.
 */
const QUIZ_PARAMS = ['ref', 'then', 'test', 'quizArm', 'consultArm', 'emailGate', 'person', 'track']

/**
 * ── A goal's own screen ─────────────────────────────────────────────────────
 * `/quiz?goal=muscle` is what an ad for a goal links to. A known goal is
 * served by `/quiz/goal/[slug]` (the address bar keeps the link, tags and
 * all), so `/quiz` stays static for everyone else. `start=quiz` (the shop
 * banner) goes straight into the quiz instead; an unknown goal gets the chooser.
 * The slugs are listed here rather than imported: proxy keeps no app modules.
 */
export const GOAL_SLUGS = new Set([
  'muscle', 'lean', 'energy', 'performance', 'recovery', 'mass', 'hydration', 'health',
  'sleep', 'stress', 'focus', 'immune', 'skin-hair-nails', 'gut', 'menopause',
])

function goalScreen(req: NextRequest): URL | null {
  if (req.nextUrl.pathname !== '/quiz') return null
  const goal = req.nextUrl.searchParams.get('goal')?.toLowerCase()
  if (!goal || !GOAL_SLUGS.has(goal) || req.nextUrl.searchParams.get('start') === 'quiz') return null
  const url = req.nextUrl.clone()
  url.pathname = `/quiz/goal/${goal}`
  return url
}

export function proxy(req: NextRequest) {
  const toQuiz = req.nextUrl.pathname === '/' && QUIZ_PARAMS.some((k) => req.nextUrl.searchParams.has(k))
  const goalUrl = goalScreen(req)
  const response = toQuiz
    ? NextResponse.redirect(new URL(`/quiz${req.nextUrl.search}`, req.url), 307)
    : goalUrl
      ? NextResponse.rewrite(goalUrl)
      : NextResponse.next()

  // `?code=JAN15` on any link (an ad's code) is banked the same way as a
  // partner's `?ref=`: the basket's code box applies it, and an invalid one
  // fails quietly there (`PartnerCodeBox`). `CodeLinkNotice` says it's applied.
  const ref = req.nextUrl.searchParams.get('code') ?? req.nextUrl.searchParams.get('ref')
  if (ref && PLAUSIBLE.test(ref)) {
    response.cookies.set(REFERRAL_COOKIE, ref.toUpperCase(), {
      maxAge: THIRTY_DAYS_SECONDS,
      path: '/',
      sameSite: 'lax',
      httpOnly: false, // the basket reads it to pre-fill the code box
    })
  }

  // Mint the bucket once. Re-minting on every request would reshuffle people
  // between arms mid-visit and make the experiment unreadable.
  if (parseBucket(req.cookies.get(BUCKET_COOKIE)?.value) == null) {
    response.cookies.set(BUCKET_COOKIE, String(mintBucket()), {
      maxAge: NINETY_DAYS_SECONDS,
      path: '/',
      sameSite: 'lax',
      httpOnly: false, // no secret in it, and the client mirrors the arm anyway
    })
  }

  const pinned = parseArm(req.nextUrl.searchParams.get('quizArm'))
  if (pinned) {
    response.cookies.set(ARM_COOKIE, pinned, {
      maxAge: NINETY_DAYS_SECONDS,
      path: '/',
      sameSite: 'lax',
      httpOnly: false,
    })
  }

  // `?consultArm=consult|quiz` pins the hero's front door (H11), for QA and
  // founder review, the same way `?quizArm=` pins the quiz. It has no effect
  // while the rollout is off: then the consult is only at /quizv2, signed in.
  const consultPinned = parseConsultArm(req.nextUrl.searchParams.get('consultArm'))
  if (consultPinned) {
    response.cookies.set(CONSULT_ARM_COOKIE, consultPinned, {
      maxAge: NINETY_DAYS_SECONDS,
      path: '/',
      sameSite: 'lax',
      httpOnly: false,
    })
  }

  // `?emailGate=asked|open` pins a group in the email test, for QA and founder
  // review. No effect while the test is off.
  const gatePinned = parseEmailGateGroup(req.nextUrl.searchParams.get('emailGate'))
  if (gatePinned) {
    response.cookies.set(EMAIL_GATE_COOKIE, gatePinned, {
      maxAge: NINETY_DAYS_SECONDS,
      path: '/',
      sameSite: 'lax',
      httpOnly: false,
    })
  }

  return response
}

export const config = {
  /**
   * Page requests only. A referral link lands on a page and a visitor arrives
   * on one; running this on every asset and API call would cost far more than
   * it could ever catch.
   */
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)'],
}
