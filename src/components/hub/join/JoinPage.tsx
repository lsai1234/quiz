"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { PlainPage } from "@/components/hub/PlainPage";
import { MemberPrices } from "@/components/shop/hub/MemberPrices";
import { WeekBuilder } from "@/components/shop/hub/WeekBuilder";
import { ShopFooter } from "@/components/shop/ShopFooter";
import { Button, Disclosure, Input, Note, buttonSurface } from "@/components/system";
import { body, display, meta, stack, strong, title } from "@/components/training/styles";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { getAttribution, track } from "@/lib/analytics/events";
import { HUB_PLAN_COPY as C, shortDate } from "@/lib/hub-plan/copy";
import type { JoinState } from "@/lib/hub-plan/server";
import type { HubShowView } from "@/lib/hub-plan/show-view";
import { HUB_SHOW_COPY as S, type DealExample } from "@/lib/hub-plan/showcase";
import hubToday from "./hub-today.webp";

/**
 * /shop/hub: the one page that explains the member hub (`/hub` sends people
 * here), in the hub's own look. A picture of the real thing, the two ways to
 * get it (free with any order, or £X a month), the plan builder to try, and
 * everything else folded away.
 *
 * Someone whose hub is already open is sent to it instead of to the shop.
 * Each part is there only while its feature is on. Joining: an account (the
 * hub lives in one), then the payment, then the hub's setup.
 */
interface PlanState {
  join: JoinState;
  signedIn: boolean;
  email: string | null;
  /** Their hub is open now, whichever way it was opened. */
  hubOpen: boolean;
}

export function JoinPage({ view, examples }: { view: HubShowView; examples: DealExample[] }) {
  const reduced = useReducedMotion();
  const [state, setState] = useState<PlanState | null>(null);
  const [joining, setJoining] = useState(false);
  const [failed, setFailed] = useState(false);
  // The account and payment form, opened by its button or a link to #join.
  const [form, setForm] = useState(false);
  const formRef = useRef<HTMLDivElement>(null);
  const pressed = useRef(false);

  useEffect(() => {
    const open = () => {
      if (window.location.hash === "#join") setForm(true);
    };
    open();
    window.addEventListener("hashchange", open);
    return () => window.removeEventListener("hashchange", open);
  }, []);

  useEffect(() => {
    if (form && pressed.current) formRef.current?.focus({ preventScroll: true });
  }, [form]);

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
  const open = Boolean(state?.hubOpen) || member;
  const price = C.amount(monthly);
  const primary = buttonSurface("primary", "lg");
  const ghost = buttonSurface("ghost", "lg");

  const perks = [
    S.perkExtras,
    view.tryNewPct != null ? S.perkTryNew(view.tryNewPct) : null,
    view.giftBoxes.length > 0 ? S.perkGifts(view.giftBoxes) : null,
  ].filter(Boolean).join(" ");

  return (
    <>
      <PlainPage
        wide
        end={
          <Link href="/shop" className={buttonSurface("ghost", "sm").className} style={buttonSurface("ghost", "sm").style}>
            {S.shopLink}
          </Link>
        }
      >
        <div data-hub-join>
        <div className="grid items-start lg:grid-cols-2" style={{ gap: "var(--space-6) var(--space-8)" }}>
          <div style={stack("var(--space-5)")}>
            <header>
              <h1 style={{ ...display, fontSize: "var(--text-hero)", lineHeight: 0.95 }}>{S.pageTitle}</h1>
              <p style={{ ...body, fontSize: "var(--text-lead)", marginTop: "var(--space-3)" }}>{S.explain(view.training, view.deals)}</p>
            </header>
            <figure className="lg:hidden">
              <HubPicture short />
            </figure>

            {/* The two ways to get it. */}
            <section aria-label={S.waysTitle} className="hub-list">
              <div className="hub-row" style={{ ...stack("var(--space-3)"), paddingBlock: "var(--space-5)" }} data-hub-free>
                <div>
                  <h2 style={title}>{open ? S.freeOpenTitle : S.freeTitle}</h2>
                  <p style={{ ...body, marginTop: "var(--space-1)" }}>{open ? S.freeOpenBody : S.freeBody}</p>
                </div>
                {open ? (
                  <Link href="/myhub" className={`${primary.className} w-full`} style={primary.style}>{S.openCta}</Link>
                ) : (
                  <div className="flex flex-col sm:flex-row" style={{ gap: "var(--space-1)" }}>
                    <Link href="/shop" className={`${primary.className} sm:flex-1`} style={primary.style} onClick={() => track("hub_page_preview", { what: "shop-top" })}>{S.shopCta}</Link>
                    <Link href="/quiz" className={ghost.className} style={ghost.style}>{S.quizCta}</Link>
                  </div>
                )}
              </div>
              {onSale && (
                <div id="join" className="hub-row" style={{ ...stack("var(--space-3)"), paddingBlock: "var(--space-5)" }}>
                  <div>
                    <h2 id="hub-join-title" style={title} data-hub-join-price>{S.ownTitle(price)}</h2>
                    <p style={{ ...body, marginTop: "var(--space-1)" }}>{S.ownHas(view.training, trainer && view.checks ? trainer.name : null, view.deals)}</p>
                    <p style={{ ...meta, marginTop: "var(--space-1)" }} data-hub-join-not>{S.ownNot}</p>
                  </div>
                  {!form ? (
                    <Button variant="secondary" size="lg" fullWidth onClick={() => { pressed.current = true; setForm(true); }} data-hub-join-open>
                      {S.ownCta(price)}
                    </Button>
                  ) : (
                    <div ref={formRef} tabIndex={-1} role="group" aria-labelledby="hub-join-title" style={{ ...stack("var(--space-4)"), outline: "none" }}>
                      {!state || !j ? (
                        <p style={body} role="status">{S.joinLoading}</p>
                      ) : member ? (
                        <Note tone="positive">{j.refusal === "already" ? C.already : C.included}</Note>
                      ) : !state.signedIn ? (
                        <JoinAccount onAuthenticate={authenticate} />
                      ) : (
                        <>
                          {state.email && (
                            <p className="flex flex-wrap items-center justify-between" style={{ ...body, gap: "var(--space-2)" }}>
                              {C.signedInAs(state.email)}
                              <Button variant="ghost" size="sm" onClick={() => void logout()}>{S.signOut}</Button>
                            </p>
                          )}
                          {j.firstChargeAt && <Note tone="info">{C.freeDays(shortDate(j.firstChargeAt))}</Note>}
                          <Button variant="primary" size="lg" fullWidth onClick={() => void join()} disabled={joining} data-hub-join-cta>
                            {joining ? C.starting : C.cta(monthly)}
                          </Button>
                          {failed && <Note tone="critical" live="assertive">{C.failed}</Note>}
                        </>
                      )}
                      {j?.refusal === null && (
                        <p style={meta}>
                          {C.terms}{" "}
                          <Link href="/legal/member-hub" className="system-focus underline">{C.termsLink}</Link>
                        </p>
                      )}
                    </div>
                  )}
                  <p style={meta}>{C.priceSub}</p>
                </div>
              )}
            </section>
          </div>
          <figure className="hidden lg:block">
            <HubPicture />
          </figure>
        </div>

        {view.training && (
          <section aria-labelledby="hub-try-title" style={{ marginTop: "var(--space-8)" }} data-hub-try>
            <h2 id="hub-try-title" style={display}>{S.tryTitle}</h2>
            <p style={{ ...body, marginTop: "var(--space-2)" }}>{S.tryPlanBody}</p>
            <div className="storefront" style={{ marginTop: "var(--space-4)", background: "transparent" }}>
              <WeekBuilder reduced={reduced} />
            </div>
            <p style={{ ...meta, marginTop: "var(--space-3)" }}>{trainer && view.checks ? S.realPlanChecked(trainer.name) : S.realPlan}</p>
          </section>
        )}

        <section aria-labelledby="hub-answers-title" style={{ marginTop: "var(--space-8)" }}>
          <h2 id="hub-answers-title" style={display}>{S.answersTitle}</h2>
          <ul className="hub-list" style={{ marginTop: "var(--space-3)" }} data-hub-answers>
            <Fold q={S.takeTitle}>{S.takeBody}</Fold>
            {view.training && <Fold q={S.trainTitle}>{[S.trainBody, S.trainRun, trainer && view.checks ? S.trainChecked(trainer.name) : null].filter(Boolean).join(" ")}</Fold>}
            {view.deals && (
              <Fold
                q={S.saveTitle}
                extra={examples.length > 0 && <div className="storefront" style={{ marginTop: "var(--space-3)", background: "transparent" }}><MemberPrices examples={examples} /></div>}
              >
                {S.saveBody}
              </Fold>
            )}
            {trainer && <Fold q={S.trainerTitle(trainer.name)}>{[trainer.bio, S.trainerBody(trainer.name)].filter(Boolean).join(" ")}</Fold>}
            {S.answers.map(([q, a]) => <Fold key={q} q={q}>{a}</Fold>)}
            <Fold q={S.answerPerksTitle}>{perks}</Fold>
            {onSale && <Fold q={S.answerPayTitle}>{S.answerPay}</Fold>}
          </ul>
        </section>
        </div>
      </PlainPage>
      <div className="storefront"><ShopFooter /></div>
    </>
  );
}

/** Today in the hub, as a member sees it: a screenshot of the real page with a sample member's plan in it. */
function HubPicture({ short = false }: { /** Its top only, so the two ways to get it are close by on a phone. */ short?: boolean }) {
  return (
    <>
      <Image
        src={hubToday}
        alt={S.pictureAlt}
        priority
        sizes="(min-width: 1024px) 26rem, 100vw"
        style={{ width: "100%", maxWidth: "26rem", height: "auto", ...(short ? { aspectRatio: "39 / 41", objectFit: "cover", objectPosition: "top" } : {}), marginInline: "auto", border: "1px solid var(--edge-strong)", borderRadius: "var(--radius-card)" }}
      />
      <figcaption style={{ ...meta, marginTop: "var(--space-2)", textAlign: "center" }}>{S.pictureNote}</figcaption>
    </>
  );
}

function Fold({ q, extra, children }: { q: string; extra?: React.ReactNode; children: string }) {
  return (
    <li>
      <Disclosure summary={q}>
        <p style={body}>{children}</p>
        {extra}
      </Disclosure>
    </li>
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
