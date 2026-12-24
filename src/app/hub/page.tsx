import { redirect } from 'next/navigation'

/** An ad's tags; anything else in the link is for the members' hub. */
const AD_PARAM = /^(utm_[a-z]+|fbclid|gclid|ttclid|msclkid|code)$/

/**
 * `/hub` is what older ads and emails link to. The hub is explained on one
 * page, `/shop/hub`, so an ad's link goes there with everything it carried; an
 * email's (`?change=…`) goes on to the members' hub.
 */
export default async function HubPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams
  const to = Object.keys(params).every((k) => AD_PARAM.test(k)) ? '/shop/hub' : '/myhub'
  const q = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) for (const x of [v ?? []].flat()) q.append(k, x)
  redirect(q.size ? `${to}?${q}` : to)
}
