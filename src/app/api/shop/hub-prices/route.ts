import { NextResponse } from 'next/server'
import { getResolvedCatalogue } from '@/lib/catalogue/resolve'
import { dealExamples } from '@/lib/hub-plan/show-view'
import { getLiveOfferSettings } from '@/lib/offer/store'

/** GET /api/shop/hub-prices → { examples }: today's shop and member prices, for the shop's hub tile. Prices only, never a cost. */
export const dynamic = 'force-dynamic'

export async function GET() {
  const settings = await getLiveOfferSettings()
  const products = settings.services.deals ? await getResolvedCatalogue().then((c) => c.products).catch(() => []) : []
  return NextResponse.json({ examples: dealExamples(products, settings) }, { headers: { 'Cache-Control': 'public, max-age=60, s-maxage=300' } })
}
