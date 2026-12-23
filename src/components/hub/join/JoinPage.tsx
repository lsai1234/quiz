"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Button as ShopButton, buttonClasses } from "@/components/storefront";
import { Button, Input, Note } from "@/components/system";
import { Icon } from "@/components/ui/Icon";
import { DayArc } from "@/components/shop/hub/DayArc";
import { RunningLow } from "@/components/shop/hub/RunningLow";
import { TrainerScene } from "@/components/shop/hub/scenes";
import { WeekBuilder } from "@/components/shop/hub/WeekBuilder";
import { meta, strong } from "@/components/hub/home/ui";
import { ShopFooter } from "@/components/shop/ShopFooter";
import { ShopPageHeader } from "@/components/shop/ShopPageHeader";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { getAttribution, track } from "@/lib/analytics/events";
import { HUB_PLAN_COPY as C, shortDate } from "@/lib/hub-plan/copy";
import type { JoinState } from "@/lib/hub-plan/server";
import { scrollBehavior } from "@/lib/shop/scroll-behavior";
import type { HubShowView } from "@/lib/hub-plan/show-view";
import { HUB_SHOW_COPY as S, showcaseDay, type DealExample } from "@/lib/hub-plan/showcase";

/**
 * /shop/hub: the member hub on its own, £X a month, to try before joining. It
 * opens on the plan builder itself, landing a week as you watch; then a day to
 * drag through, the trainer, and a tub running down. Each part is there only
 * while its feature is on. Under them the price, an account (the hub lives in
 * one), then the payment. After paying, the quiz in hub mode builds their plan
 * and lands them in the hub (`/?then=hub`).
 *
 * Beside it, always: a stack brings the hub free for 90 days, with no
 * subscription and nothing to cancel.
 */
interface PlanState {
  join: JoinState;
  signedIn: boolean;
  email: string | null;
}

export function JoinPage({ view, examples }: { view: HubShowView; examples: DealExample[] }) {
  const reduced = useReducedMotion()
  const [state, setState] = useState<PlanState | null>(null)
  const [joining, setJoining] = useState(false)
  const [failed, setFailed] = useState(false)
  const [ask, setAsk] = useState(0)
  const joinRef = useRef<HTMLElement>(null)
  const [joinSeen, setJoinSeen] = useState(false)

  useEffect(() => {
    const el = joinRef.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    // Away from the moment the join panel reaches the screen, and below it.
    const io = new IntersectionObserver(([e]) => setJoinSeen(e.isIntersecting || e.boundingClientRect.top < 0))
    io.observe(el)
    return () => io.disconnect()
  }, [])

  // Its own sign-in check, not the hub's: the hub's load sets up a demo plan on
  // mock deployments, which would turn this page into "already included".
  const load = useCallback(async () => {
    const res = await fetch('/api/hub/plan', { cache: 'no-store' }).catch(() => null)
    if (res?.ok) setState((await res.json()) as PlanState)
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const authenticate = useCallback(
    async (mode: 'login' | 'signup', email: string, password: string): Promise<string | null> => {
      const res = await fetch(`/api/auth/${mode}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) }).catch(() => null)
      if (!res) return 'Check your connection and try again.'
      if (!res.ok) return ((await res.json().catch(() => null)) as { error?: string } | null)?.error ?? 'That didn’t work. Please try again.'
      await load()
      return null
    },
    [load],
  )

  const logout = useCallback(async () => {
    await fetch('/api/auth/logout', { method: 'POST' }).catch(() => null)
    await load()
  }, [load])

  async function join() {
    setJoining(true);
    setFailed(false);
    const res = await fetch("/api/hub/plan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ attribution: getAttribution() }),
    }).catch(
      () => null,
    );
    const data = res
      ? ((await res.json().catch(() => null)) as {
          checkoutUrl?: string;
        } | null)
      : null;
    if (res?.ok && data?.checkoutUrl) {
      window.location.assign(data.checkoutUrl);
      return;
    }
    setJoining(false);
    if (res?.status === 409) void load();
    else setFailed(true);
  }

  const { trainer } = view;
  const j = state?.join ?? null;
  const monthly = j?.monthly ?? view.monthly;
  const onSale = j?.onSale ?? view.onSale;
  const member = j?.refusal === "already" || j?.refusal === "included";
  const includes = [
    view.training ? C.includeTraining : null,
    trainer && view.checks ? C.includeTrainerChecks(trainer.name) : null,
    trainer ? C.includeTrainer(trainer.name) : null,
    view.training ? C.includeWorkout : null,
    view.deals ? C.includeDeals : null,
  ].filter((x): x is string => Boolean(x));

  return (
    <div className="storefront sf-page min-h-[100dvh]">
      <ShopPageHeader />
      <main className="sf-hp" data-hub-join>
        <header className="sf-hp-hero">
          <h1 className="sf-display">{view.training ? S.heroTitle : S.heroTitleNoPlan}</h1>
          <p>{view.training ? S.heroIntro : S.heroIntroNoPlan}</p>
        </header>

        {view.training && (
          <section className="sf-hp-first" aria-label={S.yourWeek}>
            <WeekBuilder reduced={reduced} />
            <p className="sf-hp-foot">{trainer && view.checks ? S.realPlanChecked(trainer.name) : S.realPlan}</p>
          </section>
        )}

        <section className="sf-hp-part" aria-labelledby="hub-day-title">
          <div className="sf-hp-words">
            <h2 id="hub-day-title" className="sf-title">{S.dayTitle}</h2>
            <p>{S.dayBody}</p>
          </div>
          <DayArc items={showcaseDay(view.training)} />
        </section>

        {trainer && (
          <section className="sf-hp-part" aria-labelledby="hub-trainer-title">
            <div className="sf-hp-words">
              <h2 id="hub-trainer-title" className="sf-title">{S.trainerTitle(trainer.name)}</h2>
              {trainer.facts.length > 0 && (
                <dl className="sf-hp-facts" aria-label={S.trainerFacts(trainer.name)}>
                  {trainer.facts.map((f) => (
                    <div key={f.what}>
                      <dt>{f.what}</dt>
                      <dd className="sf-tnum">{f.figure}</dd>
                    </div>
                  ))}
                </dl>
              )}
              {trainer.bio && <p>{trainer.bio}</p>}
              <p>{S.trainerBody(trainer.name)}</p>
            </div>
            <div className="sf-hp-panel sf-hp-ask">
              <TrainerScene trainer={trainer} ask={ask} onAsk={(i) => { setAsk(i); track("hub_page_preview", { what: "ask" }) }} reduced={reduced} />
            </div>
          </section>
        )}

        {view.deals && (
          <section className="sf-hp-part" aria-labelledby="hub-deals-title">
            <div className="sf-hp-words">
              <h2 id="hub-deals-title" className="sf-title">{S.dealsTitle}</h2>
              <p>{S.dealsBody}</p>
            </div>
            <RunningLow examples={examples} />
          </section>
        )}

        <section ref={joinRef} id="join" className="sf-hp-join" aria-labelledby="hub-join-title">
          <div className="sf-hp-offer">
            <h2 id="hub-join-title" className="sf-title">{view.training && view.checks ? C.title : S.joinTitle}</h2>
            {onSale ? (
              <>
                <p className="sf-hp-price sf-tnum" data-hub-join-price>{C.price(monthly)}</p>
                <p className="sf-hp-small">{C.priceSub}</p>
                <h3 className="sf-hp-h3">{C.includesTitle}</h3>
                <ul className="sf-hp-list">
                  {includes.map((line) => (
                    <li key={line}>
                      <span aria-hidden><Icon name="check" size={16} /></span>
                      {line}
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="sf-hp-small">{C.offSale}</p>
            )}
          </div>

          <div className="sf-hp-panel sf-hp-pay">
            {!onSale ? (
              <Link href="/quiz" className={buttonClasses("primary", "lg")}>{C.freeWithStackCta}</Link>
            ) : !state || !j ? (
              <p className="sf-hp-small" role="status">{S.joinLoading}</p>
            ) : member ? (
              <>
                <Note tone="positive">{j.refusal === "already" ? C.already : C.included}</Note>
                <Link href="/myhub" className={buttonClasses("primary", "lg")}>{C.openHub}</Link>
              </>
            ) : !state.signedIn ? (
              <JoinAccount onAuthenticate={authenticate} />
            ) : (
              <>
                {state.email && (
                  <p className="sf-hp-small sf-hp-signed">
                    <span>{C.signedInAs(state.email)}</span>
                    <ShopButton variant="ghost" size="sm" onClick={() => void logout()}>{S.signOut}</ShopButton>
                  </p>
                )}
                {j.firstChargeAt && <Note tone="info">{C.freeDays(shortDate(j.firstChargeAt))}</Note>}
                <ShopButton variant="primary" size="lg" onClick={() => void join()} disabled={joining} data-hub-join-cta>
                  {joining ? C.starting : C.cta(monthly)}
                </ShopButton>
                {failed && (
                  <Note tone="critical" live="assertive">
                    {C.failed}
                  </Note>
                )}
              </>
            )}
            {onSale && j?.refusal === null && (
              <>
                <div>
                  <h3 className="sf-hp-h3">{C.stepsTitle}</h3>
                  <ol className="sf-hp-steps">
                    {[C.step1, C.step2, C.step3].map((step) => <li key={step}>{step}</li>)}
                  </ol>
                </div>
                <p className="sf-hp-small">
                  {C.terms} <Link href="/legal/member-hub" className="sf-hp-textlink">{C.termsLink}</Link>
                </p>
              </>
            )}
          </div>
        </section>

        {onSale && (
          <section className="sf-hp-free" data-hub-join-free>
            <div>
              <h2 className="sf-hp-h3">{C.freeWithStackTitle}</h2>
              <p className="sf-hp-small">{C.freeWithStack(monthly * 3)}</p>
            </div>
            <Link href="/quiz" className={buttonClasses("secondary", "md")}>{C.freeWithStackCta}</Link>
          </section>
        )}
      </main>
      <ShopFooter />

      {/* The way to join, at the thumb, until the join panel itself is on screen. */}
      {onSale && (
        <div className="sf-hp-bar" data-away={joinSeen} inert={joinSeen}>
          <p className="sf-tnum">
            <b>{C.price(monthly)}</b>
            <span>{C.shopFree}</span>
          </p>
          {member ? (
            <Link href="/myhub" className={buttonClasses("primary", "md")}>{C.openHub}</Link>
          ) : (
            <a
              href="#join"
              className={buttonClasses("primary", "md")}
              onClick={(e) => {
                e.preventDefault()
                joinRef.current?.scrollIntoView({ behavior: scrollBehavior(), block: "start" })
              }}
            >
              {S.joinBar}
            </a>
          )}
        </div>
      )}
    </div>
  );
}

/** The account step: make one, or sign in. The hub lives in an account. */
function JoinAccount({
  onAuthenticate,
}: {
  onAuthenticate: (
    mode: "login" | "signup",
    email: string,
    password: string,
  ) => Promise<string | null>;
}) {
  const [mode, setMode] = useState<"signup" | "login">("signup");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(await onAuthenticate(mode, email.trim(), password));
    setBusy(false);
  }

  return (
    <form
      onSubmit={(e) => void submit(e)}
      data-hub-join-account
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "var(--space-3)",
      }}
    >
      <div>
        <p style={strong}>{C.accountTitle}</p>
        <p style={{ ...meta, marginTop: "var(--space-1)" }}>{C.accountBody}</p>
      </div>
      <Input
        label="Email"
        type="email"
        autoComplete="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        required
      />
      <Input
        label="Password"
        type="password"
        autoComplete={mode === "signup" ? "new-password" : "current-password"}
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        required
      />
      {error && (
        <Note tone="critical" live="assertive">
          {error}
        </Note>
      )}
      <Button
        type="submit"
        variant="primary"
        size="lg"
        fullWidth
        disabled={busy}
      >
        {busy ? "One sec…" : mode === "signup" ? "Create account" : "Sign in"}
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => setMode(mode === "signup" ? "login" : "signup")}
      >
        {mode === "signup"
          ? "Already have an account? Sign in"
          : "New here? Create an account"}
      </Button>
    </form>
  );
}
