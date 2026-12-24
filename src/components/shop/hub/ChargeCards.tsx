import { HUB_SHOW_COPY as C } from '@/lib/hub-plan/showcase'

/** The two ways an order charges the hub: once, a full battery that runs for 90 days; monthly, one that stays full. */
export function ChargeCards() {
  return (
    <ul className="sf-hp-charge">
      <ChargeCard title={C.onceTitle} days={C.onceDays} body={C.onceBody} />
      <ChargeCard title={C.monthlyTitle} days={C.monthlyDays} body={C.monthlyBody} always />
    </ul>
  )
}

function ChargeCard({ title, days, body, always = false }: { title: string; days: string; body: string; always?: boolean }) {
  return (
    <li className="sf-hp-panel">
      <h3 className="sf-hp-h3">{title}</h3>
      {/* Nine cells, ten days each. */}
      <span aria-hidden className="sf-hp-battery" data-always={always}>
        {Array.from({ length: 9 }, (_, i) => <i key={i} />)}
      </span>
      <p className="sf-hp-days sf-tnum">{days}</p>
      <p className="sf-hp-small">{body}</p>
    </li>
  )
}
