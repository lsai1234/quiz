import { randomUUID } from 'crypto'
import { NextResponse } from 'next/server'
import { getHubUser } from '@/lib/auth/session'
import { BonusUnavailable, CheckoutRejected, FounderCodeRefused, PaymentStartFailed, PlanAlreadyExists, PlanPriceRefused, ShopPlanRefused, StockUnavailable, finalizeCheckout } from '@/lib/checkout/finalize'
import { requestMetadata } from '@/lib/legal/consent'
import { resolveCheckoutCode } from '@/lib/partners/referral'
import { reportError } from '@/lib/monitoring/report'
import { isPortalAuthed } from '@/lib/portal/guard'
import type { CheckoutPayload } from '@/lib/checkout/types'

export const dynamic = 'force-dynamic'

/**
 * POST /api/checkout/finalize
 * Body: CheckoutPayload → { ok, checkoutUrl, mock } | 401
 * Used by the inline (email/password) checkout account gate once the member is
 * signed in: saves their bundle + quiz and returns the payment URL.
 */
export async function POST(req: Request) {
  const user = await getHubUser()
  if (!user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  const { testCheckoutRefusal } = await import('@/lib/samples/registry')
  const testRefusal = await testCheckoutRefusal({ userId: user.id, email: user.email })
  if (testRefusal) return NextResponse.json({ error: testRefusal, code: 'test-view' }, { status: 403 })

  let body: CheckoutPayload
  try {
    body = (await req.json()) as CheckoutPayload
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }
  // A quiz plan arrives as a subscription; a monthly shop basket arrives as its
  // lines, and the server builds the subscription from them (`finalizeCheckout`).
  const shopLines = body?.shop && Array.isArray(body.shop.lines) ? body.shop.lines : null
  if (!shopLines && (!body?.subscription || !Array.isArray(body.subscription.lines))) {
    return NextResponse.json({ error: 'subscription is required' }, { status: 400 })
  }

  // What they typed, or failing that the code their link left in a cookie —
  // resolved here because a subscription can be finalized from a screen that
  // never rendered the code box.
  const payload: CheckoutPayload = { ...body, partnerCode: await resolveCheckoutCode(body.partnerCode) }

  const origin = process.env.APP_URL || req.headers.get('origin') || new URL(req.url).origin
  try {
    const result = await finalizeCheckout(user.id, user.email, payload, {
      origin,
      ...requestMetadata(req),
    })
    return NextResponse.json({ ok: true, ...result })
  } catch (err) {
    // A missing or stale consent is the member's to fix, not a server fault.
    // The code and the versions we're serving go back with the sentence so the
    // browser can open the consent gate and re-submit against the right terms,
    // rather than dead-ending on a message about a box the member never saw.
    if (err instanceof CheckoutRejected) {
      return NextResponse.json(
        { error: err.message, code: err.code, versions: err.versions },
        { status: 400 },
      )
    }
    // Something in the plan sold out. Theirs to fix — swap it — not ours.
    if (err instanceof StockUnavailable) {
      return NextResponse.json({ error: err.message, unavailable: err.unavailable }, { status: 409 })
    }
    // The free bonus can't come with this plan any more. Nothing was stored or
    // charged; the page drops the gift and says why.
    if (err instanceof PlanAlreadyExists) {
      return NextResponse.json({ error: err.message, code: 'has-plan' }, { status: 409 })
    }
    if (err instanceof FounderCodeRefused) {
      return NextResponse.json({ error: err.message, code: 'code-refused' }, { status: 409 })
    }
    if (err instanceof PlanPriceRefused) {
      return NextResponse.json({ error: err.message, code: 'price-changed' }, { status: 409 })
    }
    if (err instanceof ShopPlanRefused) {
      return NextResponse.json({ error: err.message, reason: err.reason }, { status: 409 })
    }
    if (err instanceof BonusUnavailable) {
      return NextResponse.json({ error: err.message, bonusChanged: true, bonus: null, reason: err.reason }, { status: 409 })
    }
    // Anything else — a Stripe call that failed, a write that didn't land — is
    // ours. Logged with the member's id so it can be traced, and answered with
    // JSON: rethrowing gives Next's HTML error page, which the browser can't
    // parse, so the fault surfaced to the member as "check your connection".
    //
    // The reference ties the sentence on the member's screen to the line in the
    // log. "It said try again" is not a bug report; "it said try again, ref
    // chk_7f3a91" is the log line, on the phone, without a laptop.
    const ref = `chk_${randomUUID().slice(0, 8)}`
    console.error(`[checkout/finalize] ${ref} failed for user ${user.id}:`, err)

    // Critical, and invisible without this line: the failure is caught and
    // answered with a tidy 500, so nothing throws out of the request and
    // `instrumentation.ts` never hears about it. A member who wanted to
    // subscribe just couldn't.
    //
    // `ref` goes into the context because it is the string the member is
    // looking at. Someone emails "it said chk_7f3a91" and it can be found here
    // rather than by scrolling a hosting dashboard's log tail.
    await reportError(err, {
      surface: 'checkout',
      severity: 'critical',
      path: '/api/checkout/finalize',
      userId: user.id,
      context: { ref, lines: payload.subscription?.lines?.length ?? 0 },
    })

    // A founder signed into the portal gets the real reason — they're the one
    // who has to fix it, and reading it on the device that hit the failure
    // beats going hunting for it in a hosting dashboard. Never for a customer:
    // Stripe's messages name internal ids and configuration.
    const detail = (await isPortalAuthed().catch(() => false))
      ? errorDetail(err)
      : undefined

    return NextResponse.json(
      {
        error:
          'We couldn’t start your payment just then. Your stack is saved — please try again in a moment.',
        ref,
        detail,
      },
      { status: 500 },
    )
  }
}

/** The bit of an error worth reading. Stripe's messages are the useful part. */
function errorDetail(err: unknown): string {
  if (err instanceof PaymentStartFailed) return err.message
  if (err instanceof Error) return `${err.name}: ${err.message}`
  return String(err)
}
