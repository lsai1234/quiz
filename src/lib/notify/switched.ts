/**
 * Which emails are switched on (safe in the browser, so the screens that offer
 * an email and the outbox that sends it read the same list).
 */

import type { TemplateId } from './types'

/**
 * Which emails go to people at all, for now. On: receipts, notices the terms
 * promise or that are about their money, and what someone has just asked for.
 * Off: everything else (the engagement emails), until the founders turn them
 * back on here:
 *
 *   Off            the stack guide's email (the guide itself is still in the
 *                  hub), Amp's check-in emails (check-ins are still in the
 *                  hub), member price emails, training-day
 *                  and first-week emails
 *   Receipts       an order, a plan starting, a hub membership, money back
 *                  on an item that sold out, a cancellation or plan ending
 *   Promised       a price rise (30 days' notice), a terms change, a product
 *                  swapped or taken off a plan: the terms say we email these
 *   Their money    a declined card, a settlement not taken, a payment date
 *                  that moved
 *   Asked for      "Email me this box", the code to join an order, "your password changed" (a
 *                  reset doesn't come through here at all, so it always works)
 *   Answers        the trainer has replied to something they asked or told
 *   To the team    a member's message waiting for the trainer
 *
 * Off means never stored and never sent (`queueNotification` returns it as
 * `paused`): nothing piles up to go out by surprise when it's switched back on.
 */
export const EMAILS_OFF: readonly TemplateId[] = ['stack-guide', 'check-in', 'deal-open', 'training-day', 'training-recap']

/** The off list in words, for the founders' Member emails page. */
export const EMAILS_OFF_WORDS =
  'Switched off for now: the stack guide email, Amp’s check-in emails, member price emails and training emails. They aren’t written or sent. Receipts, the notices the terms promise and anything about a member’s money still go.'

let off: readonly TemplateId[] = EMAILS_OFF

/**
 * Tests only: switch the list, to prove each email still works for the day
 * it's switched back on. Null puts the real list back.
 */
export function setEmailsOffForTests(list: readonly TemplateId[] | null): void {
  off = list ?? EMAILS_OFF
}

export function emailSwitchedOn(template: TemplateId): boolean {
  return !off.includes(template)
}
