import { NextResponse } from 'next/server'
import { isPortalAuthed } from '@/lib/portal/guard'
import { getLiveOfferSettings, getOfferSettings } from '@/lib/offer/store'
import { coachingOn } from '@/lib/offer/settings'
import { clearFeatured, ContentError, deleteReply, getFeatured, saveReply, savedReplies, setFeatured, shownFeatured, type ContentScope } from '@/lib/trainer/content'

/**
 * Founders Hub → Trainer: what the trainer writes once and uses again.
 *
 *   GET     { replies, featured, video }  (`?samples=1`: video as the test view has it)
 *   POST    { kind: 'reply', id?, title, text, tag? }       add or change a saved reply
 *           { kind: 'featured', userId, messageId, question?, answer? }  feature an answer the member said yes to
 *   DELETE  ?kind=reply&id= · ?kind=featured
 *
 * `?samples=1` on any of them is the sample inbox (Settings → Test views): its
 * featured exchange is kept apart and shows only in a test view, so nothing
 * featured there reaches the real results page.
 */
export const dynamic = 'force-dynamic'

const MESSAGES: Record<ContentError['code'], string> = {
  empty: 'Write both parts first.',
  'too-long': 'That’s too long.',
  missing: 'That answer has gone.',
  'not-shared': 'The member hasn’t said yes to sharing this one.',
}

/**
 * `samples`: the sample inbox (Test views) follows the test view's switches and
 * sees what a test view shows; everywhere else, what's really on.
 */
async function payload(samples = false) {
  const [replies, featured, settings] = await Promise.all([
    savedReplies(),
    samples ? shownFeatured(true) : getFeatured(),
    samples ? getOfferSettings() : getLiveOfferSettings(),
  ])
  return { replies, featured, video: coachingOn(settings, 'video') }
}

const scopeOf = (req: Request): ContentScope => (new URL(req.url).searchParams.get('samples') === '1' ? 'sample' : 'live')

/** The results page's proof is cached for a few minutes; a new exchange shows at once. */
async function freshProof() {
  const { forgetProof } = await import('@/lib/hub-preview/proof')
  forgetProof()
}

export async function GET(req: Request) {
  if (!(await isPortalAuthed())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  return NextResponse.json(await payload(new URL(req.url).searchParams.get('samples') === '1'))
}

export async function POST(req: Request) {
  if (!(await isPortalAuthed())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null
  if (!body) return NextResponse.json({ error: 'Invalid body' }, { status: 400 })
  const scope = scopeOf(req)
  try {
    if (body.kind === 'reply') await saveReply(body)
    else if (body.kind === 'featured' && typeof body.userId === 'string' && typeof body.messageId === 'string') {
      await setFeatured({ userId: body.userId, messageId: body.messageId, question: body.question, answer: body.answer }, new Date(), scope)
      await freshProof()
    } else return NextResponse.json({ error: 'What is this?' }, { status: 400 })
  } catch (err) {
    if (err instanceof ContentError) return NextResponse.json({ error: MESSAGES[err.code] }, { status: 400 })
    throw err
  }
  return NextResponse.json(await payload(scope === 'sample'))
}

export async function DELETE(req: Request) {
  if (!(await isPortalAuthed())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const q = new URL(req.url).searchParams
  const id = q.get('id') ?? ''
  const scope = scopeOf(req)
  if (q.get('kind') === 'reply' && id) await deleteReply(id)
  else if (q.get('kind') === 'featured') {
    await clearFeatured(scope)
    await freshProof()
  } else return NextResponse.json({ error: 'What is this?' }, { status: 400 })
  return NextResponse.json(await payload(scope === 'sample'))
}
