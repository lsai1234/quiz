import type { MemberSubscription } from '@/lib/recharge/types'
import type { ConsentSubmission } from '@/lib/legal/consent'
import type { QuizAnswers, StackLevel } from '@/lib/types'
import type { ShopPlanLineInput } from './shop-plan'

/** What a member subscribes with — persisted to their account at checkout so
 *  the hub shows their real bundle and their quiz answers when they return. */
export interface CheckoutPayload {
  /** The member's bundle as the hub manages it (built from their real stack). */
  subscription: MemberSubscription
  /** Their quiz answers + stack context, for "see your answers" in the hub. */
  quiz?: { answers: QuizAnswers; level?: StackLevel } | null
  // NOTE: this used to carry `lines: SubscriptionCheckoutLine[]` for the old
  // storefront cart. Nothing ever read it — `finalizeCheckout` builds the Stripe
  // session from the subscription's own flat monthly — so it has been removed
  // rather than left as a field the client populates and the server ignores.
  /**
   * The member ticking the terms + health box at the gate. Required — the
   * server refuses to finalize without it, and records its own view of which
   * documents that means rather than trusting this.
   */
  consent?: ConsentSubmission
  /**
   * A partner's code, as typed. Re-validated server-side in `finalizeCheckout`
   * — what the browser sends is a string, never a discount.
   */
  partnerCode?: string | null
  /**
   * The free bonus the page showed with this depth (plan Phase 4). Re-checked
   * server-side in `finalizeCheckout`; ships in the first box only.
   */
  bonus?: { productId: string; level: StackLevel } | null
  /**
   * The stack guide's seed: their day, goals and first name. Checked
   * server-side (`normaliseGuideSeed`); nothing else is taken from it.
   */
  guide?: unknown
  /**
   * A shop basket bought every month (`lib/checkout/shop-plan`). When present,
   * the server builds `subscription` from these lines and our catalogue, and
   * ignores the one sent alongside (that one only fills the account gate).
   */
  shop?: { lines: ShopPlanLineInput[]; routine?: unknown } | null
  /**
   * Where the plan came from, for the hub's words (`PlanSource`): `bundle` from a
   * bundle page, `answers` from the quiz or consult. A shop basket is always
   * `shop`, decided on the server. A label only; nothing is priced from it.
   */
  source?: 'answers' | 'bundle' | null
  /** Which ad, which way in, which goal (`lib/attribution`). Checked server-side. */
  attribution?: unknown
}
