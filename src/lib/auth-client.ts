'use client'

/** Browser-side helpers for the account APIs, shared by the hub and the
 *  checkout account gate. */

export interface AuthContext {
  user: { id: string; email: string | null; name: string } | null
  providers: { id: string; label: string }[]
  /** Whether an email provider is configured, i.e. whether a reset link can be sent. */
  canResetPassword: boolean
  /** Signed in to an account that has no password. */
  needsPassword?: boolean
}

export async function fetchAuthContext(): Promise<AuthContext> {
  try {
    const res = await fetch('/api/auth/me')
    if (!res.ok) return { user: null, providers: [], canResetPassword: false }
    const data = (await res.json()) as Partial<AuthContext>
    return {
      user: data.user ?? null,
      providers: data.providers ?? [],
      canResetPassword: data.canResetPassword ?? false,
      needsPassword: data.needsPassword ?? false,
    }
  } catch {
    return { user: null, providers: [], canResetPassword: false }
  }
}

/**
 * Ask for a reset link. Resolves to an error message, or null when the request
 * was accepted.
 *
 * "Accepted" deliberately does not mean "an email was sent" — the server answers
 * the same way for an address it has never seen, and the UI must not imply
 * otherwise. See `/api/auth/forgot-password`.
 */
export async function requestPasswordReset(email: string): Promise<string | null> {
  try {
    const res = await fetch('/api/auth/forgot-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    })
    if (res.ok) return null
    const data = (await res.json().catch(() => ({}))) as { error?: string }
    return data.error ?? 'Something went wrong — try again'
  } catch {
    return 'Network error — try again'
  }
}

/** `name`: what to call them, when creating one. `key`: from one of our emails, proving the address is theirs. */
export interface SignInExtra {
  /** Creating one without a password: they choose it after paying. */
  later?: boolean
  name?: string
  key?: string
}

/** Sign in / create an account with email + password. Resolves to an error
 *  message, or null on success (the session cookie is set server-side). */
export async function authenticateAccount(
  mode: 'login' | 'signup',
  email: string,
  password: string,
  extra: SignInExtra = {},
): Promise<string | null> {
  try {
    const res = await fetch(`/api/auth/${mode === 'signup' ? 'signup' : 'login'}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, ...extra }),
    })
    const data = (await res.json()) as { user?: unknown; error?: string }
    if (!res.ok || !data.user) return data.error ?? 'Something went wrong — try again'
    return null
  } catch {
    return 'Network error — try again'
  }
}

/** Whose inbox a code goes to: an address, or the order whose page they're on. */
export type CodeTo = { email: string } | { order: string } | { session_id: string }

export type CodeAnswer = { ok: true } | { ok: false; error: string }

async function postCode(body: unknown): Promise<{ ok: boolean; data: { error?: string; reason?: string } }> {
  const res = await fetch('/api/auth/code', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  return { ok: res.ok, data: (await res.json().catch(() => ({}))) as { error?: string; reason?: string } }
}

export async function sendCode(to: CodeTo): Promise<CodeAnswer> {
  const r = await postCode(to).catch(() => null)
  return r?.ok ? { ok: true } : { ok: false, error: r?.data.error ?? 'That didn’t go through. Try again.' }
}

/** The code they typed: signed in when it's right. */
export async function enterCode(to: CodeTo, code: string, name?: string): Promise<CodeAnswer> {
  const r = await postCode({ ...to, code, ...(name ? { name } : {}) }).catch(() => null)
  if (r?.ok) return { ok: true }
  if (!r) return { ok: false, error: 'That didn’t go through. Try again.' }
  return {
    ok: false,
    error:
      r.data.reason === 'wrong'
        ? 'That code isn’t right. Check the email and try again.'
        : r.data.reason
          ? 'That code has run out. Ask for a new one.'
          : (r.data.error ?? 'That didn’t go through. Try again.'),
  }
}
