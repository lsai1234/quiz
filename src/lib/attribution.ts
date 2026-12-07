import { goalSetupFor } from '@/lib/goals/setup'

/**
 * Which ad an order came from: the campaign tags on the link someone landed
 * on, the way in they took, and the goal they came for.
 *
 * Ads are judged on orders in the Founders Hub, not on Meta's own figures,
 * and most visitors never accept ad cookies. So none of this depends on the
 * Meta pixel. The tags are read from the landing address once
 * (`lib/analytics/visit.ts`), kept for the visit beside the analytics' own
 * per-tab record (the same lifetime, and the same "turn this off" on the
 * privacy page), sent with the checkout request, written into Stripe's
 * metadata, and saved on the order and on the plan.
 *
 * Shared by the browser and the server. The server never trusts the shape it
 * is sent: `sanitiseAttribution` is the only way in.
 */
export const ENTRY_ROUTES = ['quick-quiz', 'amp-consult', 'shop', 'bundle', 'hub', 'direct'] as const
export type EntryRoute = (typeof ENTRY_ROUTES)[number]

export const ENTRY_ROUTE_LABELS: Record<EntryRoute, string> = {
  'quick-quiz': 'Quick quiz',
  'amp-consult': 'Amp Consult',
  shop: 'Shop',
  bundle: 'Session Stack',
  hub: 'Member hub',
  direct: 'Direct',
}

/**
 * Which quiz built what was bought: the stack on the results page came from
 * the quick quiz or the Amp Consult; anything else (a shop basket, a Session
 * Stack, a deal) was built with neither. Separate from the way in, which is
 * where the visit started: someone who lands on the shop and then takes a quiz
 * came in through the shop and built with that quiz.
 */
export const BUILT_WITH = ['quick-quiz', 'amp-consult', 'none'] as const
export type BuiltWith = (typeof BUILT_WITH)[number]

export const BUILT_WITH_LABELS: Record<BuiltWith, string> = {
  'quick-quiz': 'Quick quiz',
  'amp-consult': 'Amp Consult',
  none: 'Neither',
}

export interface Attribution {
  utm_source?: string
  utm_medium?: string
  utm_campaign?: string
  /** The ad's name, from Meta's `{{ad.name}}`: what ads are compared on. */
  utm_content?: string
  utm_term?: string
  route?: EntryRoute
  /** The goal's public slug (`lean`, never `cutting`). */
  goal?: string
  /** Which quiz built what was bought (`BUILT_WITH`). */
  built?: BuiltWith
}

const clip = (v: unknown, n = 100): string | undefined => {
  if (typeof v !== 'string') return undefined
  const t = v.trim()
  return t ? t.slice(0, n) : undefined
}

/** Whatever arrived, narrowed to an `Attribution`, or null when it says nothing. */
export function sanitiseAttribution(raw: unknown): Attribution | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const out: Attribution = {
    utm_source: clip(r.utm_source)?.toLowerCase(),
    utm_medium: clip(r.utm_medium)?.toLowerCase(),
    utm_campaign: clip(r.utm_campaign),
    utm_content: clip(r.utm_content),
    utm_term: clip(r.utm_term),
    route: typeof r.route === 'string' && (ENTRY_ROUTES as readonly string[]).includes(r.route) ? (r.route as EntryRoute) : undefined,
    goal: goalSetupFor(clip(r.goal, 40))?.slug,
    built: typeof r.built === 'string' && (BUILT_WITH as readonly string[]).includes(r.built) ? (r.built as BuiltWith) : undefined,
  }
  for (const k of Object.keys(out) as (keyof Attribution)[]) {
    if (out[k] === undefined) delete out[k]
  }
  return Object.keys(out).length > 0 ? out : null
}

/**
 * The same, as Stripe metadata: flat strings, one key each, nothing empty.
 * Merged into the checkout session's metadata and, for a plan, the
 * subscription's, so the Stripe dashboard can answer "which ad?" on its own.
 */
export function attributionMetadata(a: Attribution | null | undefined): Record<string, string> {
  if (!a) return {}
  const out: Record<string, string> = {}
  if (a.utm_source) out.utm_source = a.utm_source
  if (a.utm_medium) out.utm_medium = a.utm_medium
  if (a.utm_campaign) out.utm_campaign = a.utm_campaign
  if (a.utm_content) out.utm_content = a.utm_content
  if (a.utm_term) out.utm_term = a.utm_term
  if (a.route) out.entry_route = a.route
  if (a.goal) out.goal = a.goal
  if (a.built) out.built_with = a.built
  return out
}

/**
 * The way in, from the page a visit landed on and which quiz it started.
 *
 * `land` is the landing path, with `?goal=` kept when the visit landed on a
 * goal's screen (see `buildVisitContext`). `door` is `quiz` or `consult` once
 * one of them was started. The quiz's own address with no goal is the chooser:
 * it counts as whichever of the two they started, and as the quick quiz when
 * they started neither, because `/quiz` is the quick quiz's address.
 */
export function entryRouteFor(land: string | null | undefined, door?: string | null): EntryRoute {
  if (!land) return 'direct'
  const [path] = land.split('?')
  if (path === '/consult' || path.startsWith('/consult/') || path === '/quizv2') return 'amp-consult'
  if (path === '/quiz') return door === 'consult' ? 'amp-consult' : 'quick-quiz'
  if (path === '/hub' || path === '/shop/hub') return 'hub'
  if (path.startsWith('/bundles/')) return 'bundle'
  if (path === '/' || path === '/shop' || path.startsWith('/shop/') || path.startsWith('/product/')) return 'shop'
  return 'direct'
}

/** The goal a landing path carries (`/quiz?goal=muscle` → `muscle`), or null. */
export function landingGoalOf(land: string | null | undefined): string | null {
  if (!land) return null
  const q = land.indexOf('?')
  if (q < 0) return null
  return goalSetupFor(new URLSearchParams(land.slice(q + 1)).get('goal'))?.slug ?? null
}

/** Paths whose `?goal=` is kept on the landing record. */
export function keepsGoalParam(path: string): boolean {
  return path === '/quiz' || path === '/consult' || path === '/shop'
}

/**
 * `campaign` on a visit's analytics row holds the campaign and the ad together
 * (`New year › C4 Pick your goal`), so the funnel can be filtered by either
 * without a column of its own. These split it again.
 */
export const AD_SEPARATOR = ' › '

export function joinCampaign(campaign: string | null | undefined, ad: string | null | undefined): string | null {
  const c = campaign?.trim() || ''
  const a = ad?.trim() || ''
  if (!a) return c || null
  return `${c || '(no campaign)'}${AD_SEPARATOR}${a}`
}

export function splitCampaign(value: string | null | undefined): { campaign: string | null; ad: string | null } {
  if (!value) return { campaign: null, ad: null }
  const at = value.indexOf(AD_SEPARATOR)
  if (at < 0) return { campaign: value, ad: null }
  const campaign = value.slice(0, at)
  return { campaign: campaign === '(no campaign)' ? null : campaign, ad: value.slice(at + AD_SEPARATOR.length) || null }
}
