import { redirect } from 'next/navigation'

/**
 * `/shop/duel?a={product}&b={product}`: two products head to head, for an ad
 * that compares them. The shop opens its duel on arrival (`ShopShell`); the
 * link's other parameters (an ad's tags, a code) come along.
 */
export default async function DuelPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams
  const q = new URLSearchParams()
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? ''
  const a = one(params.a).trim()
  const b = one(params.b).trim()
  for (const [k, v] of Object.entries(params)) if (k !== 'a' && k !== 'b' && typeof v === 'string') q.set(k, v)
  if (a && b) q.set('duel', `${a},${b}`)
  const rest = q.toString()
  redirect(`/shop${rest ? `?${rest}` : ''}`)
}
