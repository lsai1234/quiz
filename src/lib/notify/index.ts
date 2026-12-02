/**
 * Notification resolver
 * ─────────────────────
 * Single decision point for how member emails leave the building. Deliberately
 * the same shape as the supplier and payments resolvers, so there is one obvious
 * pattern for "manual vs live".
 *
 * There are three rungs on the ladder, and you climb them as the volume
 * justifies it. Every rung uses the same emails and the same page — only who
 * presses send changes:
 *
 *   `manual` (default) — no provider at all. The email waits in the Founders
 *       Hub for a human to copy into their own mail client and tick off. No API
 *       key, no domain verification, and the promise that a member is told still
 *       holds.
 *
 *   `gmail` — send through the Google Workspace account the business already
 *       has. No third-party service and nothing further to pay for: Workspace
 *       allows 2,000 messages a day, which is far past what this needs. Uses
 *       Gmail's HTTP API rather than SMTP, because Vercel blocks outbound port
 *       25 and SMTP from a serverless function hangs rather than fails.
 *
 *   `resend` — a dedicated email provider. Worth moving to when volume grows or
 *       when bounce handling and per-message delivery data start to matter;
 *       until then it is a second account to run for no gain.
 *
 *   `auto` — whichever provider is configured, sending everything by itself.
 *
 * Resolution order: explicit `NOTIFY_SOURCE` env, else MANUAL.
 *
 * `mock` is a fourth, test-only mode: sends and forgets, so the delivered path
 * is exercisable without a provider.
 *
 * Server-only.
 */
import type { NotificationProvider, TemplateId } from './types'

/** Which provider actually delivers — `manual` meaning "a person does". */
export type NotificationSource = 'manual' | 'mock' | 'resend' | 'gmail'
export type NotificationMode = 'auto' | 'manual' | 'mock' | 'resend' | 'gmail'

export function hasResendCredentials(): boolean {
  return Boolean(process.env.RESEND_API_KEY)
}

/**
 * Gmail needs a refresh token; the client id and secret can be the ones the
 * social login already uses, so the token is the only thing that says
 * "somebody has actually connected a mailbox".
 */
export function hasGmailCredentials(): boolean {
  return Boolean(
    process.env.GMAIL_REFRESH_TOKEN &&
      (process.env.GMAIL_CLIENT_ID || process.env.GOOGLE_CLIENT_ID) &&
      (process.env.GMAIL_CLIENT_SECRET || process.env.GOOGLE_CLIENT_SECRET),
  )
}

export function getNotificationMode(): NotificationMode {
  const raw = (process.env.NOTIFY_SOURCE ?? 'manual').toString().trim().toLowerCase()
  if (raw === 'resend') return 'resend'
  if (raw === 'gmail') return 'gmail'
  if (raw === 'auto') return 'auto'
  if (raw === 'mock') return 'mock'
  return 'manual'
}

/**
 * How email leaves right now. A forced `resend` without an API key falls back to
 * MANUAL rather than silently dropping anything — a missing key must never mean
 * a member's plan changed and nobody told them. The email stays in the queue
 * where a human can see it and send it.
 */
export function getNotificationSource(): NotificationSource {
  const mode = getNotificationMode()
  if (mode === 'manual') return 'manual'
  if (mode === 'mock') return 'mock'
  if (mode === 'gmail') return hasGmailCredentials() ? 'gmail' : 'manual'
  if (mode === 'resend') return hasResendCredentials() ? 'resend' : 'manual'
  // `auto` does not name a provider, so take whichever is actually configured.
  if (hasResendCredentials()) return 'resend'
  return hasGmailCredentials() ? 'gmail' : 'manual'
}

/** True when there is no provider at all — copy it out and tick it off. */
export function isManualMode(): boolean {
  return getNotificationSource() === 'manual'
}

/**
 * True when the hub can send an email itself, i.e. a provider is configured.
 * Drives the Send button: no provider, no button.
 */
export function canSendFromHub(): boolean {
  return getNotificationSource() !== 'manual'
}

// ─── What sends by itself, and what waits for a person ───────────────────────

/**
 * How much leaves without anyone pressing anything.
 *
 *   `none`          — everything waits in the hub. The default with no provider,
 *                     because there is nothing to send with.
 *   `confirmations` — receipts send themselves; everything else waits. **The
 *                     default once a provider is configured.**
 *   `all`           — nothing waits.
 *
 * The split is not a compromise between the other two, it is the right answer,
 * and the reason is that the two kinds of email have opposite failure modes:
 *
 *  • A **receipt** is expected within seconds of paying. Its content was decided
 *    entirely by what the customer just did, there is no judgement in it, and a
 *    human in the loop can only make it late. A confirmation that arrives the
 *    next morning — because nobody was at a laptop on Sunday — reads as a shop
 *    that has lost the order, and generates the support email it was meant to
 *    prevent.
 *  • Everything else says something we **decided**: a product swapped, a price
 *    raised, a plan settled. Those have judgement in them, they are occasionally
 *    wrong, and they are worth a person's eyes before several hundred people
 *    read them. Nobody is waiting on them by the second.
 */
export type AutoSendPolicy = 'none' | 'confirmations' | 'all'

/**
 * The templates that send themselves under the `confirmations` policy.
 *
 * Deliberately a short, explicit list rather than a rule about streams or
 * naming. Adding an email to it means deciding that nobody needs to read it
 * before a customer does, and that decision should cost a line in this file.
 *
 * `password-reset` is NOT here, and its absence is not an oversight: it does not
 * go through the queue at all. A reset link cannot wait for a policy, a flush or
 * a person, so `./account` renders it, sends it through the provider in the same
 * call, and leaves behind an audit row with the link taken out. See the note on
 * `recordDirectSend`.
 */
// The stack guide goes with the confirmation, and the check-ins follow it:
// part of the order, nothing to judge, and every check-in carries its way out.
// A trainer's answer, and the trainer's alert that a question is waiting: both asked for, nothing to judge.
// The hub membership's receipts: it started, its payment moved, it was cancelled. Confirmations of what they did.
// The copy of a stack: asked for that second, at the gate, with nothing in it to judge.
const SELF_SENDING: readonly TemplateId[] = ['order-confirmation', 'subscription-confirmation', 'stack-guide', 'check-in', 'stack-copy', 'deal-open', 'order-link-code', 'trainer-reply', 'trainer-question', 'training-day', 'training-recap', 'hub-plan-welcome', 'hub-plan-moved', 'hub-plan-cancelled']

export function getAutoSendPolicy(): AutoSendPolicy {
  const raw = (process.env.NOTIFY_AUTO_SEND ?? '').trim().toLowerCase()

  // An explicit setting always wins — including over `NOTIFY_SOURCE=auto`, so
  // "send everything, except actually send nothing while I look at something"
  // is one variable rather than a re-plumbing.
  if (raw === 'none' || raw === 'off') return 'none'
  if (raw === 'all') return canSendFromHub() ? 'all' : 'none'
  if (raw === 'confirmations') return canSendFromHub() ? 'confirmations' : 'none'

  // `NOTIFY_SOURCE=auto` predates this setting and meant "all". Still does.
  if (getNotificationMode() === 'auto' && (hasResendCredentials() || hasGmailCredentials())) return 'all'
  if (getNotificationSource() === 'mock') return 'all'

  // A provider, but no explicit instruction: receipts go, decisions wait.
  return canSendFromHub() ? 'confirmations' : 'none'
}

/** Whether this particular email goes without anyone pressing anything. */
export function sendsAutomatically(template: TemplateId): boolean {
  const policy = getAutoSendPolicy()
  if (policy === 'none') return false
  if (policy === 'all') return true
  return SELF_SENDING.includes(template)
}

/** True when anything at all sends unattended. */
export function isAutoSendEnabled(): boolean {
  return getAutoSendPolicy() !== 'none'
}

/** Throws in manual mode — nothing should be asking for a provider there. */
export async function getNotifier(): Promise<NotificationProvider> {
  const source = getNotificationSource()
  if (source === 'resend') {
    const { createResendProvider } = await import('./providers/resend')
    return guardForTesting(createResendProvider())
  }
  if (source === 'gmail') {
    const { createGmailProvider } = await import('./providers/gmail')
    return guardForTesting(createGmailProvider())
  }
  const { createMockProvider } = await import('./providers/mock')
  return createMockProvider()
}

/**
 * A real provider, held to the test allowlist until payments are live (see
 * `./allowlist`). Asked at send time, from the same switch the checkout reads.
 */
async function guardForTesting(provider: NotificationProvider): Promise<NotificationProvider> {
  const { guardedForTesting } = await import('./allowlist')
  return guardedForTesting(provider, async () => {
    const { currentStripeWorld } = await import('@/lib/payments')
    return currentStripeWorld() === 'live'
  })
}

/**
 * The fallback sending address.
 *
 * Each email now leaves from its own stream's address — see `./streams` — which
 * is resolved when it is queued and stored on the row. This remains for the two
 * cases that have no stream: a notification written before streams existed, and
 * a deployment that has only ever set `NOTIFY_FROM`.
 */
export function fromAddress(): string {
  return process.env.NOTIFY_FROM || 'CHRGD <hello@chrgd.dev>'
}

/** Absolute base for hub deep links — emails can't use relative URLs. */
export function appBaseUrl(): string {
  return (process.env.APP_URL || 'http://localhost:3000').replace(/\/+$/, '')
}

export * from './types'
export * from './streams'
