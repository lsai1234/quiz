/**
 * The email test's addresses (`stack_emails`, migration v28), server-only.
 *
 *   save      one row per address given at the gate, with its visit, which
 *             quiz, and whether they ticked news and offers
 *   purge     a year after it was given, a row goes (the daily job)
 *   erase     every row for an address, on account deletion
 *   compare   the hub's side-by-side: the two groups' funnels from the visits,
 *             and orders placed later from an address given at the gate
 *
 * The copy of their stack goes through the outbox like every other email.
 */

import { randomUUID } from 'crypto'
import { getEngine } from '@/lib/db'
import { now } from '@/lib/db/migrations'
import type { EmailGateGroup } from '@/lib/experiments/email-gate'
import { RETENTION } from '@/lib/legal/content'

/** How long an address given at the gate is kept: the privacy notice says the same, from the same constant. */
export const KEEP_DAYS = RETENTION.stackEmailDays

export type StackEmailQuiz = 'quiz' | 'v2' | 'consult'

import { cleanEmail } from './client'
export { cleanEmail }

export async function saveStackEmail(input: { email: string; sessionId: string | null; quiz: StackEmailQuiz; marketingOptIn: boolean }): Promise<{ id: string }> {
  const db = await getEngine()
  const id = randomUUID()
  await db.run(
    'INSERT INTO stack_emails (id, email, session_id, quiz, marketing_opt_in, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    [id, input.email, input.sessionId, input.quiz, input.marketingOptIn ? 1 : 0, now()],
  )
  return { id }
}

/** A year after it was given, an address goes. Never throws. */
export async function purgeStackEmails(at = new Date()): Promise<void> {
  try {
    const db = await getEngine()
    const before = new Date(at.getTime() - KEEP_DAYS * 86_400_000).toISOString()
    await db.run('DELETE FROM stack_emails WHERE created_at < ?', [before])
  } catch {
    // The next run tries again.
  }
}

/** Every row for an address: account deletion. */
export async function eraseStackEmails(email: string): Promise<void> {
  const clean = cleanEmail(email)
  if (!clean) return
  const db = await getEngine()
  await db.run('DELETE FROM stack_emails WHERE email = ?', [clean])
}

// ─── The comparison ──────────────────────────────────────────────────────────

export interface GroupFunnel {
  /** Visits that reached the point their stack would show. */
  reached: number
  /** Gave an email (the asked group only). */
  gaveEmail: number
  sawStack: number
  checkout: number
  ordered: number
  /** Pence, from orders in the same visit. */
  revenuePence: number
  /** Orders placed later, in another visit, from an address given at the gate. */
  laterOrders: number
}

export interface EmailGateComparison {
  since: string
  groups: Record<EmailGateGroup, GroupFunnel>
  /** Addresses given, and how many ticked news and offers. */
  emails: number
  marketing: number
}

type VisitRow = { email_gate: string | null; email_at: string | null; results_at: string | null; checkout_at: string | null; purchase_at: string | null; purchase_pence: number | null }

const emptyFunnel = (): GroupFunnel => ({ reached: 0, gaveEmail: 0, sawStack: 0, checkout: 0, ordered: 0, revenuePence: 0, laterOrders: 0 })

/** The two groups' funnels from visit rows: pure, for the tests. */
export function funnelsFrom(rows: readonly VisitRow[]): Record<EmailGateGroup, GroupFunnel> {
  const groups: Record<EmailGateGroup, GroupFunnel> = { asked: emptyFunnel(), open: emptyFunnel() }
  for (const r of rows) {
    if (r.email_gate !== 'asked' && r.email_gate !== 'open') continue
    const g = groups[r.email_gate]
    g.reached++
    if (r.email_at) g.gaveEmail++
    if (r.results_at) g.sawStack++
    if (r.checkout_at) g.checkout++
    if (r.purchase_at) {
      g.ordered++
      g.revenuePence += Number(r.purchase_pence ?? 0)
    }
  }
  return groups
}

/** The hub's comparison, over the visits since `since` (founders' own visits left out). */
export async function compareEmailGate(since: string): Promise<EmailGateComparison> {
  const db = await getEngine()
  const rows = await db.all<VisitRow>(
    'SELECT email_gate, email_at, results_at, checkout_at, purchase_at, purchase_pence FROM analytics_sessions WHERE gate_at >= ? AND internal = 0 AND email_gate IS NOT NULL',
    [since],
  )
  const groups = funnelsFrom(rows)
  const given = await emailsGivenSince(since)
  groups.asked.laterOrders = given.laterOrders
  return { since, groups, emails: given.emails, marketing: given.marketing }
}

/**
 * The addresses given at the gate since `since`: how many, how many ticked news
 * and offers, and the orders placed later under one of them. People rather
 * than visits, so Analytics' visit filters don't narrow these.
 */
export async function emailsGivenSince(since: string): Promise<{ emails: number; marketing: number; laterOrders: number }> {
  const db = await getEngine()
  const emails = await db.all<{ email: string; session_id: string | null; marketing_opt_in: number; created_at: string }>(
    'SELECT email, session_id, marketing_opt_in, created_at FROM stack_emails WHERE created_at >= ?',
    [since],
  )
  // Later orders: an order placed after the address was given, under that address, outside the visit it was given in.
  let later = 0
  try {
    // Paid orders only: an abandoned checkout isn't an order.
    const orders = await db.all<{ email: string; created_at: string }>(
      "SELECT email, created_at FROM orders WHERE created_at >= ? AND status NOT IN ('pending_payment', 'cancelled', 'failed')",
      [since],
    )
    const given = new Map<string, string>()
    for (const e of emails) if (!given.has(e.email) || e.created_at < given.get(e.email)!) given.set(e.email, e.created_at)
    for (const o of orders) {
      const at = given.get(String(o.email ?? '').toLowerCase())
      // An hour after: an order in the visit itself is already counted above.
      if (at && o.created_at > new Date(Date.parse(at) + 3_600_000).toISOString()) later++
    }
  } catch {
    // An orders table without an email column (an old database) just means none counted.
  }
  return { emails: emails.length, marketing: emails.filter((e) => Number(e.marketing_opt_in) === 1).length, laterOrders: later }
}
