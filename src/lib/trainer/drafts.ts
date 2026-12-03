/**
 * The one AI call behind plan feedback's suggested changes (Founders Hub →
 * Trainer), server-only. `feedback-draft.ts` builds the request; this sends it.
 *
 * Sent to OpenAI: the member's comment with emails, phone numbers and links
 * taken out (`redact`). Never the member's name, email or a clip. Nothing is
 * kept there (`store: false`). Nothing reaches a plan until a founder approves.
 */
import OpenAI from 'openai'
import { recordAi } from '@/lib/consult/ai/audit'
import { COPY_MODEL } from '@/lib/consult/ai/copy'

export const DRAFT_MODEL = COPY_MODEL
export const DRAFT_TIMEOUT_MS = 20_000

/** The OpenAI call, swappable in tests: the request body in, the reply's JSON text out. */
export type CreateFn = (body: Record<string, unknown>) => Promise<string | null>

/** A member's words without an email address, a phone number or a link. */
export function redact(text: string): string {
  return text
    .replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g, '[email]')
    .replace(/\bhttps?:\/\/\S+|\bwww\.\S+/gi, '[link]')
    .replace(/\+?\d[\d\s().-]{7,}\d/g, '[number]')
    .replace(/\s+/g, ' ')
    .trim()
}

/** One structured call: parsed JSON, or null (and logged either way). */
export async function call(subject: 'question' | 'feedback', body: Record<string, unknown>, create?: CreateFn): Promise<unknown | null> {
  const apiKey = process.env.OPENAI_API_KEY
  if (!apiKey && !create) {
    void recordAi({ at: Date.now(), route: 'trainer-draft', subject, model: DRAFT_MODEL, ms: 0, outcome: 'unavailable' })
    return null
  }
  const t0 = Date.now()
  try {
    const raw = create
      ? await create(body)
      : ((
          await new OpenAI({ apiKey }).chat.completions.create({ ...(body as unknown as OpenAI.Chat.ChatCompletionCreateParamsNonStreaming), store: false }, {
            timeout: DRAFT_TIMEOUT_MS,
            maxRetries: 0,
          })
        ).choices[0]?.message?.content?.trim() ?? null)
    if (!raw) {
      void recordAi({ at: t0, route: 'trainer-draft', subject, model: DRAFT_MODEL, ms: Date.now() - t0, outcome: 'fallback', reason: 'empty' })
      return null
    }
    const parsed = JSON.parse(raw) as unknown
    void recordAi({ at: t0, route: 'trainer-draft', subject, model: DRAFT_MODEL, ms: Date.now() - t0, outcome: 'ok' })
    return parsed
  } catch {
    void recordAi({ at: t0, route: 'trainer-draft', subject, model: DRAFT_MODEL, ms: Date.now() - t0, outcome: 'error' })
    return null
  }
}
