'use client'

import { useEffect, useState } from 'react'
import { Button, Input, Note } from '@/components/system'
import { CodeSignIn } from '@/components/auth/CodeSignIn'
import { ForgotPassword } from '@/components/auth/ForgotPassword'
import { ProviderButtons } from '@/components/auth/ProviderButtons'
import { CHRGDMark } from '@/components/brand/CHRGDLogo'
import type { CodeTo, SignInExtra } from '@/lib/auth-client'
import { SIGN_IN_COPY as C } from '@/lib/auth/copy'

interface Props {
  /** Sign in or create an account. Resolves to an error message, or null on success. */
  onAuthenticate: (mode: 'login' | 'signup', email: string, password: string, extra?: SignInExtra) => Promise<string | null>
  loading?: boolean
  /** OAuth providers the server has configured (which buttons to show). */
  providers?: { id: string; label: string }[]
  /**
   * Whether a reset link can actually be emailed. False hides the way in
   * entirely — a "forgot password?" link on a deployment with no mail provider
   * sends the one member who most needs help to wait for an email that is never
   * coming.
   */
  canResetPassword?: boolean
  /** Signed in with an emailed code: the session is there to read. */
  onSignedIn?: () => void | Promise<void>
}

export function HubLogin({ onAuthenticate, loading, providers = [], canResetPassword = false, onSignedIn = () => window.location.reload() }: Props) {
  /** `open`: from an order, one button. `code`: a code to an address they type. */
  const [mode, setMode] = useState<'login' | 'signup' | 'forgot' | 'open' | 'code'>('login')
  /** The order they came from, and its address as it may be shown. */
  const [from, setFrom] = useState<{ to: CodeTo; shown: string } | null>(null)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  /** From one of our emails to this address: proves it's theirs, so their orders join (`lib/hub/email-proof`). */
  const [key, setKey] = useState<string | undefined>()
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [failedProviderId, setFailedProviderId] = useState<string | null>(null)

  /**
   * A social sign-in that failed comes back here as `?auth_error=<provider>`,
   * and until something read it the member landed on a login screen that looked
   * exactly like the one they'd just left — no error, no explanation, nothing
   * to suggest their tap had done anything at all.
   *
   * Read once and the URL cleaned straight away, so a refresh doesn't resurrect
   * a stale failure. The *message* is derived at render rather than stored,
   * because the provider list arrives from the server a beat later and the id
   * on its own can't be shown to anyone.
   *
   * `?forgot=1` arrives the same way and opens the reset form directly. It is
   * what the "ask for a new link" button points at — from a dead reset link, and
   * from the audit copy of a reset email if anyone ever re-sends one by hand.
   */
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const failed = params.get('auth_error')
    const forgot = params.get('forgot')
    // From the "Your member hub is ready" email and the order confirmation: the
    // order's email, filled in, so their order joins the account they make.
    const prefill = params.get('email')
    setKey(params.get('key') ?? undefined)
    if (prefill && /\S+@\S+\.\S+/.test(prefill) && prefill.length < 200) {
      setEmail(prefill)
      if (params.get('new') === '1') {
        // They've bought and have no account: a code to that inbox is the whole of it.
        if (canResetPassword) {
          setFrom({ to: { email: prefill }, shown: prefill })
          setMode('open')
        } else setMode('signup')
      }
    }
    // From an order's own page, which never carries the whole address: the order's id stands for it.
    const order = params.get('order')
    const session = params.get('session_id')
    if (order || session) {
      if (!canResetPassword) setMode('signup')
      else {
        const to: CodeTo = session ? { session_id: session } : { order: order! }
        void fetch(`/api/auth/code?${new URLSearchParams({ ...to })}`)
          .then((r) => (r.ok ? r.json() : null))
          .then((d: { to: string | null } | null) => {
            if (!d?.to) return
            setFrom({ to, shown: d.to })
            setMode('open')
          })
          .catch(() => {})
      }
    }
    if (!failed && !forgot) return
    if (failed) setFailedProviderId(failed)
    if (forgot) setMode('forgot')
    const url = new URL(window.location.href)
    url.searchParams.delete('auth_error')
    url.searchParams.delete('forgot')
    window.history.replaceState({}, '', `${url.pathname}${url.search}`)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the address they arrived on, read once
  }, [])

  // Named only when it's a provider we actually offer, so the query parameter
  // can never print text of its own choosing onto the page.
  const failedProvider = providers.find((p) => p.id === failedProviderId)
  const ssoError = failedProviderId
    ? `That ${failedProvider ? `${failedProvider.label} ` : ''}sign-in didn’t complete. Try again, or use your email and password.`
    : null

  const valid = /\S+@\S+\.\S+/.test(email) && password.length >= (mode === 'signup' ? 8 : 1) && (mode !== 'signup' || name.trim().length > 0)

  const submit = async () => {
    if (!valid || submitting || (mode !== 'login' && mode !== 'signup')) return
    setSubmitting(true)
    setError(null)
    const err = await onAuthenticate(mode, email.trim(), password, { ...(mode === 'signup' ? { name: name.trim() } : {}), ...(key ? { key } : {}) })
    if (err) {
      setError(err)
      setSubmitting(false)
    }
  }


  return (
    // `hub-app` turns on the hub's look (`app/hub.css`); there's no shell here to do it.
    <div className="my-hub hub-app min-h-[80vh] flex flex-col justify-center px-6 max-w-sm mx-auto">
      {/* The one screen in the app that greets a member by name carried no
          brand mark at all. */}
      <CHRGDMark size={34} className="mb-5" />
      <h1 className="hub-name mb-3" style={{ fontSize: 'var(--text-hero)' }}>
        {mode === 'forgot' ? 'Forgotten password' : 'Your member hub'}
      </h1>
      <p className="text-sm text-[var(--ink-2)] leading-relaxed mb-7">
        {mode === 'forgot'
          ? 'Happens to everyone. We’ll email you a link and you’ll be back in a minute.'
          : mode === 'open' && from
            ? C.openLine(from.shown)
            : mode !== 'signup'
            ? 'Sign in with the email you ordered with: your guide, member prices, training plan and, on a monthly plan, your deliveries.'
            : 'Use the email you ordered with, so we can find your orders.'}
      </p>

      {mode === 'forgot' && (
        <ForgotPassword
          initialEmail={email}
          onBack={() => {
            setMode('login')
            setError(null)
          }}
        />
      )}

      {mode === 'open' && from && (
        <div style={{ display: 'grid', gap: 'var(--space-3)' }}>
          <CodeSignIn to={from.to} shown={from.shown} cta={C.openCta} onDone={onSignedIn} />
          <div>
            <Button variant="ghost" size="sm" className="underline" onClick={() => setMode('login')}>
              {C.passwordInstead}
            </Button>
          </div>
        </div>
      )}

      {mode === 'code' && (
        <div style={{ display: 'grid', gap: 'var(--space-3)' }}>
          <Input label="Email address" type="email" inputMode="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <CodeSignIn key={email} to={{ email: email.trim() }} shown={email.trim()} before={() => /\S+@\S+\.\S+/.test(email)} onDone={onSignedIn} />
          <div>
            <Button variant="ghost" size="sm" className="underline" onClick={() => setMode('login')}>
              {C.passwordInstead}
            </Button>
          </div>
        </div>
      )}

      {(mode === 'login' || mode === 'signup') && (
        <>
          {ssoError && (
            <Note icon="alert-triangle" tone="critical" live="assertive" className="w-full mb-4 text-left">
              {ssoError}
            </Note>
          )}

          <form
            onSubmit={(e) => { e.preventDefault(); void submit() }}
            className="w-full space-y-3"
          >
            {/* `hideLabel`, not no label: these had a placeholder and nothing
                else, so a screen reader announced two unnamed edit boxes and a
                placeholder vanishes the moment you start typing. The name is
                real now; it is simply not given a line above a two-field form
                that plainly says what it is. */}
            {mode === 'signup' && (
              <Input label="First name" hideLabel autoComplete="given-name" placeholder="Your first name" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
            )}
            <Input
              label="Email address"
              hideLabel
              type="email"
              inputMode="email"
              autoComplete="email"
              placeholder="you@email.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <Input
              label="Password"
              hideLabel
              type="password"
              autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
              placeholder={mode === 'signup' ? 'Choose a password (8+ characters)' : 'Password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />

            {error && (
              <Note icon="alert-triangle" tone="critical" live="assertive">
                {error}
              </Note>
            )}

            <Button type="submit" variant="primary" size="lg" fullWidth disabled={!valid || loading || submitting}>
              {submitting ? 'One sec…' : mode === 'login' ? 'Sign in' : 'Create account'}
            </Button>
          </form>

          {/* Under the form and only when signing in: it is the answer to a
              failed attempt, and putting it on the sign-up screen would offer to
              reset a password nobody has chosen yet. Carries the email already
              typed across with it — retyping the address you just got wrong is
              the last thing this screen should ask for. */}
          {mode === 'login' && canResetPassword && (
            <Button
              variant="ghost"
              size="sm"
              fullWidth={false}
              onClick={() => { setMode('forgot'); setError(null) }}
              className="mt-3 underline"
            >
              Forgotten your password?
            </Button>
          )}
          {mode === 'login' && canResetPassword && (
            <Button variant="secondary" fullWidth onClick={() => { setMode('code'); setError(null) }} className="mt-3">
              {C.codeInstead}
            </Button>
          )}

          <ProviderButtons providers={providers} returnTo="/myhub" />

          <Button
            variant="ghost"
            size="sm"
            fullWidth={false}
            onClick={() => { setMode(mode === 'login' ? 'signup' : 'login'); setError(null) }}
            className="mt-4 underline"
          >
            {mode === 'login' ? 'New here? Create an account' : 'Already have an account? Sign in'}
          </Button>

        </>
      )}
    </div>
  )
}
