import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { PublicHub } from '@/components/hub/public/PublicHub'
import { publicHubView } from '@/lib/hub/public'
import { getOfferSettings } from '@/lib/offer/store'

/** The member hub, for anyone: what an ad for the hub links to. */
export const metadata: Metadata = {
  title: 'CHRGD | Your member hub',
  description: 'Free with every order: your products timed to your day.',
  alternates: { canonical: '/hub' },
}

// Per request: a feature switched off in the Founders Hub leaves this page at once.
export const dynamic = 'force-dynamic'

/** An ad's tags; anything else in the link is for the members' hub. */
const AD_PARAM = /^(utm_[a-z]+|fbclid|gclid|ttclid|msclkid|code)$/

export default async function HubPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams
  if (Object.keys(params).some((k) => !AD_PARAM.test(k))) {
    const q = new URLSearchParams()
    for (const [k, v] of Object.entries(params)) for (const x of Array.isArray(v) ? v : v != null ? [v] : []) q.append(k, x)
    redirect(`/myhub?${q.toString()}`)
  }
  return <PublicHub view={publicHubView(await getOfferSettings())} />
}
