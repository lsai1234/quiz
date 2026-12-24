import type { Metadata } from 'next'
import { JoinPage } from '@/components/hub/join/JoinPage'
import { HUB_PLAN_COPY } from '@/lib/hub-plan/copy'
import { getResolvedCatalogue } from '@/lib/catalogue/resolve'
import { dealExamples, hubShowView } from '@/lib/hub-plan/show-view'
import { getOfferSettings } from '@/lib/offer/store'

export const metadata: Metadata = {
  title: HUB_PLAN_COPY.pageTitle,
  description: HUB_PLAN_COPY.intro,
  alternates: { canonical: '/shop/hub' },
}

// Per request: a feature switched off in the Founders Hub leaves this page at once.
export const dynamic = 'force-dynamic'

/** The member hub: what it is, how an order brings it free, and £X a month on its own (`lib/hub-plan`). */
export default async function ShopHubPage() {
  const settings = await getOfferSettings()
  // The page never waits on, or falls over with, the catalogue: no examples, just the words.
  const products = settings.services.deals ? await getResolvedCatalogue().then((c) => c.products).catch(() => []) : []
  return <JoinPage view={hubShowView(settings)} examples={dealExamples(products, settings)} />
}
