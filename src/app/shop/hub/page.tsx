import type { Metadata } from 'next'
import { JoinPage } from '@/components/hub/join/JoinPage'
import { HUB_PLAN_COPY } from '@/lib/hub-plan/copy'
import { hubShowView } from '@/lib/hub-plan/show-view'
import { getOfferSettings } from '@/lib/offer/store'

export const metadata: Metadata = {
  title: HUB_PLAN_COPY.pageTitle,
  description: HUB_PLAN_COPY.intro,
}

// Per request: a feature switched off in the Founders Hub leaves this page at once.
export const dynamic = 'force-dynamic'

/** The member hub on its own (`lib/hub-plan`): try it, the price, joining. */
export default async function ShopHubPage() {
  return <JoinPage view={hubShowView(await getOfferSettings())} />
}
