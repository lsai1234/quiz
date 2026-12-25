"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Button as ShopButton, buttonClasses } from "@/components/storefront";
import { Button, Input, Note } from "@/components/system";
import { Icon } from "@/components/ui/Icon";
import { DayArc } from "@/components/shop/hub/DayArc";
import { ChargeCards } from "@/components/shop/hub/ChargeCards";
import { MemberPrices } from "@/components/shop/hub/MemberPrices";
import { DayScene, TrainerScene, WeekScene } from "@/components/shop/hub/scenes";
import { WeekBuilder } from "@/components/shop/hub/WeekBuilder";
import { meta, strong } from "@/components/hub/home/ui";
import { ShopFooter } from "@/components/shop/ShopFooter";
import { ShopPageHeader } from "@/components/shop/ShopPageHeader";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { getAttribution, track } from "@/lib/analytics/events";
import { HUB_PLAN_COPY as C, shortDate } from "@/lib/hub-plan/copy";
import type { JoinState } from "@/lib/hub-plan/server";
import type { HubShowView } from "@/lib/hub-plan/show-view";
import { HUB_SHOW_COPY as S, clock, showcaseDay, type DayCount, type DealExample } from "@/lib/hub-plan/showcase";

/**
 * /shop/hub: the one page that explains the member hub (`/hub` sends people
 * here). In order: what it is and that any order brings it free, how that
 * works, what you get, a way to the shop, then £X a month on its own with what
 * it leaves out, and quick answers. The full plan builder, the day to drag
 * through and the trainer are under all that, for anyone who wants a go.
 *
 * Someone whose hub is already open is sent to it instead of to the shop.
 * Each part is there only while its feature is on. Joining: an account (the
 * hub lives in one), then the payment, then the quiz in hub mode.
 */
interface PlanState {
  join: JoinState;
  signedIn: boolean;
  email: string | null;
  /** Their hub is open now, whichever way it was opened. */
  hubOpen: boolean;
}

export function JoinPage({ view, examples }: { view: HubShowView; examples: DealExample[] }) {
  const reduced = useReducedMotion()
  const [state, setState] = useState<PlanState | null>(null)
  const [joining, setJoining] = useState(false)
  const [failed, setFailed] = useState(false)
  const [ask, setAsk] = useState(0)
  const [days, setDays] = useState<DayCount>(3)
  const items = showcaseDay(view.training)
  const [ticked, setTicked] = useState<number[]>([items[0].at])
  // The account and payment form, opened by its button or a link to #join.
  const [form, setForm] = useState(false)
  const formRef = useRef<HTMLDivElement>(null)
  const pressed = useRef(false)
  const [formSeen, setFormSeen] = useState(false)

  useEffect(() => {
    const open = () => { if (window.location.hash === '#join') setForm(true) }
    open()
    window.addEventListener('hashchange', open)
    return () => window.removeEventListener('hashchange', open)
  }, [])

  // The bar at the foot steps aside while the form is on screen.
  useEffect(() => {
    const el = formRef.current
    if (!form || !el) return
    if (pressed.current) el.focus({ preventScroll: true })
    if (typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(([e]) => setFormSeen(e.isIntersecting))
    io.observe(el)
    return () => io.disconnect()
  }, [form])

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
    async (mode: 'login' | 'signup', email: string, password: string, name: string): Promise<string | null> => {
      const res = await fetch(`/api/auth/${mode}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password, ...(mode === 'signup' ? { name } : {}) }) }).catch(() => null)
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

  const price = C.amount(monthly);
  const open = Boolean(state?.hubOpen) || member;
  const perks = [
    S.perkExtras,
    view.tryNewPct != null ? S.perkTryNew(view.tryNewPct) : null,
    view.giftBoxes.length > 0 ? S.perkGifts(view.giftBoxes) : null,
  ].filter(Boolean).join(" ");
  const answers = [
    ...S.answers,
    [S.answerPerksTitle, perks],
    ...(onSale ? [[S.answerPayTitle, S.answerPay]] : []),
  ];
  const actions = (where: string) => open ? (
    <Link href="/myhub" className={buttonClasses("primary", "lg")}>{S.openCta}</Link>
  ) : (
    <>
      <Link href="/shop" className={buttonClasses("primary", "lg")} onClick={() => track("hub_page_preview", { what: `shop-${where}` })}>{S.shopCta}</Link>
      <Link href="/quiz" className={buttonClasses("secondary", "lg")}>{S.quizCta}</Link>
    </>
  );

  return (
    <div className="storefront sf-page min-h-[100dvh]">
      <ShopPageHeader />
      <main className="sf-hp" data-hub-join>
        <section className="sf-hp-hero" aria-labelledby="hub-title">
          <div>
            <h1 id="hub-title" className="sf-display">{S.pageTitle}</h1>
            <p className="sf-hp-lede">{S.explain(view.training, view.deals)}</p>
            <div className="sf-hp-freepanel" data-hub-free>
              <span aria-hidden><Icon name="bolt" size={22} /></span>
              <div>
                <h2 className="sf-hp-h3">{open ? S.freeOpenTitle : S.freeTitle}</h2>
                <p className="sf-hp-small">{open ? S.freeOpenBody : S.freeBody}</p>
              </div>
            </div>
            <div className="sf-hp-actions">{actions("top")}</div>
          </div>
          <div className="sf-hp-panel sf-hp-example">
            <h2 className="sf-hp-h3">{S.exampleTitle}</h2>
            <p className="sf-hp-small">{S.exampleNote}</p>
            <DayScene items={items} ticked={ticked} onTick={(at) => setTicked((now) => (now.includes(at) ? now.filter((x) => x !== at) : [...now, at]))} />
          </div>
        </section>

        <section className="sf-hp-sect" aria-labelledby="hub-how-title">
          <h2 id="hub-how-title" className="sf-title">{S.howTitle}</h2>
          <ChargeCards />
          <ol className="sf-hp-three">
            {S.steps.map(([title, body], i) => (
              <li key={title}>
                <span aria-hidden className="sf-hp-n sf-tnum">{i + 1}</span>
                <span><b>{title}</b>{body}</span>
              </li>
            ))}
          </ol>
        </section>

        <section className="sf-hp-sect" aria-labelledby="hub-get-title" data-hub-get>
          <h2 id="hub-get-title" className="sf-title">{S.getTitle}</h2>
          <div className="sf-hp-part">
            <div className="sf-hp-words">
              <h3 className="sf-hp-h">{S.takeTitle}</h3>
              <p>{S.takeBody}</p>
            </div>
            <ul className="sf-hp-panel sf-hp-takes">
              {showcaseDay(false).map((i) => (
                <li key={i.at}>
                  <span aria-hidden className="sf-hp-next-icon"><Icon name={i.icon} size={20} /></span>
                  <span className="sf-hp-take"><b>{i.what}</b>{i.note}</span>
                  <span className="sf-tnum">{clock(i.at)}</span>
                </li>
              ))}
            </ul>
          </div>
          {view.training && (
            <div className="sf-hp-part">
              <div className="sf-hp-words">
                <h3 className="sf-hp-h">{S.trainTitle}</h3>
                <p>{S.trainBody}</p>
                <p>{S.trainRun}</p>
                {trainer && view.checks && <p>{S.trainChecked(trainer.name)}</p>}
              </div>
              <div className="sf-hp-panel sf-hp-weekpanel">
                <WeekScene days={days} onDays={(d) => { setDays(d); track("hub_page_preview", { what: "days" }) }} />
              </div>
            </div>
          )}
          {view.deals && (
            <div className="sf-hp-part">
              <div className="sf-hp-words">
                <h3 className="sf-hp-h">{S.saveTitle}</h3>
                <p>{S.saveBody}</p>
              </div>
              <MemberPrices examples={examples} />
            </div>
          )}
        </section>

        <section className="sf-hp-prompt" aria-labelledby="hub-prompt-title">
          <div>
            <h2 id="hub-prompt-title" className="sf-title">{open ? S.freeOpenTitle : S.promptTitle}</h2>
            <p>{open ? S.freeOpenBody : S.promptBody}</p>
          </div>
          <div className="sf-hp-actions">{actions("middle")}</div>
        </section>

        {onSale && (
          <section id="join" className="sf-hp-join" aria-labelledby="hub-join-title">
            <div className="sf-hp-offer">
              <h2 id="hub-join-title" className="sf-title" data-hub-join-price>{S.ownTitle(price)}</h2>
              <p className="sf-hp-small">{C.priceSub}</p>
              <div className="sf-hp-has">
                <div>
                  <h3 className="sf-hp-h3">{S.ownHas}</h3>
                  <ul className="sf-hp-list">
                    {includes.map((line) => (
                      <li key={line}><span aria-hidden><Icon name="check" size={16} /></span>{line}</li>
                    ))}
                  </ul>
                </div>
                <div data-hub-join-not>
                  <h3 className="sf-hp-h3">{S.ownNot}</h3>
                  <ul className="sf-hp-list sf-hp-list--not">
                    {S.ownNotLines.map((line) => (
                      <li key={line}><span aria-hidden><Icon name="dash" size={16} /></span>{line}</li>
                    ))}
                  </ul>
                  <p className="sf-hp-small">{S.ownWhy}</p>
                </div>
              </div>
            </div>
            {!form ? (
              <ShopButton variant="secondary" size="lg" className="sf-hp-ownbtn" onClick={() => { pressed.current = true; setForm(true) }} data-hub-join-open>
                {S.ownCta(price)}
              </ShopButton>
            ) : (
              <div ref={formRef} tabIndex={-1} role="group" aria-labelledby="hub-join-title" className="sf-hp-panel sf-hp-pay">
              {!state || !j ? (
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
              {j?.refusal === null && (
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
            )}
          </section>
        )}

        <section className="sf-hp-sect" aria-labelledby="hub-answers-title">
          <h2 id="hub-answers-title" className="sf-title">{S.answersTitle}</h2>
          <div className="sf-hp-answers">
            {answers.map(([q, a]) => (
              <details key={q}>
                <summary>{q}<Icon name="chevron-down" size={18} /></summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="sf-hp-sect" aria-labelledby="hub-try-title" data-hub-try>
          <h2 id="hub-try-title" className="sf-title">{S.tryTitle}</h2>
          {view.training && (
            <section className="sf-hp-first" aria-labelledby="hub-build-title">
              <h3 id="hub-build-title" className="sf-hp-h">{S.tryPlanTitle}</h3>
              <p className="sf-hp-foot">{S.tryPlanBody}</p>
              <WeekBuilder reduced={reduced} />
              <p className="sf-hp-foot">{trainer && view.checks ? S.realPlanChecked(trainer.name) : S.realPlan}</p>
            </section>
          )}
          <section className="sf-hp-part" aria-labelledby="hub-day-title">
            <div className="sf-hp-words">
              <h3 id="hub-day-title" className="sf-hp-h">{S.dayTitle}</h3>
              <p className="sf-hp-with" data-hub-day-with>{S.dayWith}</p>
              <p>{S.dayBody}</p>
            </div>
            <DayArc items={items} />
          </section>
          {trainer && (
            <section className="sf-hp-part" aria-labelledby="hub-trainer-title">
              <div className="sf-hp-words">
                <h3 id="hub-trainer-title" className="sf-hp-h">{S.trainerTitle(trainer.name)}</h3>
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
        </section>
      </main>
      <ShopFooter />

      <div className="sf-hp-bar" data-away={formSeen} inert={formSeen} data-hub-bar>
        <p><b>{open ? S.barOpen : S.barTitle}</b></p>
        <Link href={open ? "/myhub" : "/shop"} className={buttonClasses("primary", "md")}>{open ? S.openCta : S.barCta}</Link>
      </div>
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
    name: string,
  ) => Promise<string | null>;
}) {
  const [mode, setMode] = useState<"signup" | "login">("signup");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(await onAuthenticate(mode, email.trim(), password, name.trim()));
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
      {mode === "signup" && (
        <Input label="First name" autoComplete="given-name" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} required />
      )}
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
