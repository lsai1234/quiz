import { HUB_SHOW_COPY as C, type DealExample } from '@/lib/hub-plan/showcase'

const gbp = (n: number) => `£${n.toFixed(2)}`

/**
 * Real products at the shop's own price beside the member's (`dealExamples`).
 * With none to show, nothing: the words beside it stand alone.
 */
export function MemberPrices({ examples }: { examples: DealExample[] }) {
  if (!examples.length) return null
  return (
    <div className="sf-hp-panel sf-hp-prices" data-hub-prices>
      <ul>
        {examples.map((e) => (
          <li key={e.id}>
            <span className="sf-hp-prices-name">
              <b>{e.name}</b>
              {e.size && <span>{e.size}</span>}
            </span>
            <span className="sf-hp-prices-was sf-tnum"><span>{C.shopPrice}</span>{gbp(e.shop)}</span>
            <span className="sf-hp-prices-now sf-tnum"><span>{C.memberPrice}</span><b>{gbp(e.member)}</b></span>
          </li>
        ))}
      </ul>
      <p className="sf-hp-small">{C.pricesNote}</p>
    </div>
  )
}
