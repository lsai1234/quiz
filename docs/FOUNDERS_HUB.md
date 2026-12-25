# Founders Hub — structure, pricing model, and the supplier review queue

> ### ⚠️ The scratch card is switched off (2026-08)
>
> `introOffer.scratchReveal.enabled` is now `false` and `firstMonthDiscount` is
> `0`. **There is no site-wide first-month discount.** A partner's code is the
> only extra discount on the site, on top of the subscription and bundle rates,
> which are unchanged.
>
> Anything below that describes a scratch card, its outcomes, its odds, or a
> partner code as a *floor under* the card is history. The mechanism is still in
> the code and switching it back on restores exactly what ran before — see
> `docs/PARTNER_PROGRAMME_BUILD.md` §0 D1 for what that switch costs and why the
> flat rate has to be set in the same breath.

This is the current shape of the hub. Where an older phase spec
(`PHASE6_PORTAL_SPEC.md`, `POWERBODY_STRIPE_PLAN.md`, `BUNDLES_SPEC.md`,
`PRODUCT_CHANGES_SPEC.md`, `SUBSCRIPTIONS.md`) names a `/founderhub/*` route, this
document supersedes it — those specs record what was built at the time and are
left as history rather than rewritten.

**The hub moved.** With the site now on the apex domain `getchrgd.co.uk`, the
whole tree moved `/portal/*` → `/founderhub/*` (and the customer hub `/hub` →
`/myhub`). Every route below is written in the new form. Old paths still land in
the right place — `next.config.ts` redirects them — but nothing links to them
any more. The API routes did **not** move: they are still `/api/portal/*` and
`/api/hub/*`, because nobody types those and renaming them buys nothing.

---

## 1. Navigation

The top bar was fifteen tabs, which is a filing cabinet rather than a
navigation. It is now seven, with two of them carrying a sub-nav:

| Tab | Route | What lives there |
| --- | --- | --- |
| **Dashboard** | `/founderhub` | The business at a glance (see §4). |
| **Commerce** | `/founderhub/commerce` | Review queue · Single orders · Subscriptions · Financials |
| **Products** | `/founderhub/products` | Products · Add products · Review · Fix-ups · Top 25 · Pre-built bundles · Session stacks · Coverage (see §7) |
| **Pricing** | `/founderhub/pricing` | Every pricing rule, in one place (see §2). |
| **Requires action** | `/founderhub/actions` | Product changes on live subscriptions. |
| **Emails** | `/founderhub/emails` | The outbox. |
| **Settings** | `/founderhub/settings` | Mock vs live data, supplier, payments, founder codes. |

### Routes that moved

| Was | Now |
| --- | --- |
| `/founderhub/dashboard`, then `/founderhub/products/dashboard` | `/founderhub/products` |
| `/founderhub/products/dashboard/[id]` | `/founderhub/products/item/[id]` |
| `/founderhub/coverage` | `/founderhub/products/coverage` |
| `/founderhub/readiness`, then `/founderhub/products/readiness` | `/founderhub/products?show=attention` |
| `/founderhub/supplier`, then `/founderhub/products/powerbody` | `/founderhub/products/add` |
| `/founderhub/bundles` | `/founderhub/products/bundles` |
| `/founderhub/orders` | `/founderhub/commerce/orders` |
| `/founderhub/subscriptions` | `/founderhub/commerce/subscriptions` |

### Routes that were removed

- **Bulk import** (`/founderhub/import`, `/api/portal/import`, `lib/portal/import.ts`,
  the Olivit CSV template). Products come from PowerBody via
  `/founderhub/products/add`, which maps, AI-fills and de-dupes them — the CSV
  path was a second, worse way to do the same thing.
- **Improvements backlog** (`/founderhub/backlog`, `/api/portal/backlog`,
  `lib/portal/backlog*.ts`). A to-do list inside the product it is a to-do list
  for; it belongs wherever the rest of the work is tracked.

`lib/portal/store.ts` keeps `imported` products — that is now the PowerBody
"add to catalogue" flow's storage, not the CSV importer's.

---

## 2. Pricing — one page, and the Good-price model

`/founderhub/pricing` is now the single home for every rule that decides a price:
the subscription offer and per-bundle rates, the first-month offer and scratch
card odds, delivery, profit guardrails, one-off and subscription discount tiers,
budget ceilings, and what happens when a supplier changes a product. Editing any
of them applies everywhere — quiz, shop, hub and Stripe — on save.

The page has three tabs: **The model** (one worked product), **Every product**
(the same maths over the catalogue), and **The rules** (every setting).

### The unit-economics waterfall (`lib/pricing/unit-economics.ts`)

This is the centre of the pricing area. "Margin" used to be price minus supplier
cost — one subtraction hiding four leaks, each of them real money:

| Leak | Why it bites |
| --- | --- |
| **VAT** | Shelf prices are inc-VAT by law; PowerBody quote ex-VAT. Subtracting one from the other counts up to 20% of HMRC's money as profit. |
| **Delivery** | PowerBody charge £3.25–£5.17 per order, by weight, with **no free-shipping threshold for dropshippers**. On a £20 tub that is a fifth of the price. |
| **Card fees** | 1.5% + 20p of the gross, and VAT-exempt so there is nothing to reclaim. |
| **Returns** | 14-day right to return. The goods are refunded to us; the shipping never is. |

Net all four off a £30 sale on a £10 product and an apparent 67% margin is
closer to 30%. So the module emits an ordered, signed **waterfall** — every step
named and summing exactly to the contribution — and the UI renders those steps
rather than recomputing anything. There is nowhere for a number on the screen to
come from except a row you can see.

Margins are quoted on **net revenue** (the honest denominator) with the
margin-of-gross shown beside it, so the two can't be confused.

`priceForMargin` solves the stack backwards. The free-delivery threshold makes
the equation piecewise, so both branches are solved and the one consistent with
its own answer wins; the result is then verified against the real (penny-rounded)
waterfall and nudged up if rounding left it a hundredth under target. The solver
and the display cannot disagree.

### VAT (`lib/pricing/vat.ts`, `lib/pricing/vat-position.ts`)

`vat.registered` is a pricing rule, not a display toggle — registered and
unregistered are genuinely different businesses. **It ships as `false`**, which
is the phase the business is in. Flip it the day registration takes effect and
the whole hub reprices. Per-product `vatRate` covers the zero-rated items.

`vat.supplierChargesVat` — **"PowerBody charge us VAT"** under Pricing → Rules →
VAT, shown only while unregistered — says whether PowerBody's invoices to us
carry VAT. **It ships as `true`**, because they do: the supplier prices stored
in the hub are ex VAT, PowerBody add VAT to every invoice, and until we are
registered none of it comes back — so their 20% is a cost and every supplier
price is grossed up by it. Off, costs are their prices as quoted. Registering
is `vat.registered`, not this. `supplierVatIsCost` (charged *and* unregistered) is the one
place that is decided; `costFromSupplierPrice` and `priceForMargin` both read it,
so margins, cut-offs, the hero offer (formerly the last-chance offer) and cost-price codes move together.
Turned off while their invoices still carry VAT, all of those are about a fifth
of cost too generous.

The **VAT tab** answers the three questions in the order they get asked.

**1. Am I required to register yet?** Rolling 12-month taxable turnover from real
orders against HMRC's £90,000 threshold, with the crossing date projected from
the run rate over the months we actually have (not a full year we don't — a
three-month-old business would otherwise look a quarter as busy as it is). The
threshold is on *any rolling 12 months*, not a tax year, so it can be crossed by
one good quarter; HMRC expect registration within 30 days of the end of that
month.

**2. What would it cost?** This is the part that needs care. When PowerBody's
invoices carry VAT, then while we aren't registered we eat it on everything they
charge us — a big, visible, annoying number that makes registering look
attractive. It's a trap, and the arithmetic settles it. Holding prices:

```
unregistered:  contribution = P − C(1+v)
registered:    contribution = P/(1+v) − C
difference   = v × [ P/(1+v) − C ]  =  v × your net gross margin
```

**Registering costs you the VAT rate times your margin.** Reclaiming input VAT
only wins when costs exceed net revenue — i.e. when you're already losing money.
So the panel shows *both* sides (what we'd reclaim, what we'd hand over) and the
net, because either one alone misleads. At a £45 average order and a 40% cost
ratio that's roughly £776/yr, or +8.7% on prices to stand still.

With "PowerBody charge us VAT" off there is no input side: C carries no VAT
either way, there is nothing to reclaim, and registering costs the whole of the
VAT on sales. The panel drops the "We'd claim back" card rather than showing £0,
and the verdict — which the dashboard repeats as its VAT notice — says PowerBody
don't charge us VAT instead of talking about VAT we can't reclaim. Expect the net
cost and the reprice figure to be much larger in that reading (the reprice is
just over the VAT rate itself).

The reprice figure is deliberately **bigger** than the per-order cost: raising a
price also raises the VAT and card fee on the increment, so it has to be grossed
up to net the shortfall. Both sides of that calculation use the same delivery
assumption — solving them differently made it read as a price *cut*, which is
the bug the test `quotes a reprice that actually restores the contribution`
exists to prevent.

**3. What don't we know?** Stated on the panel: the Flat Rate Scheme, zero-rated
products, Making Tax Digital, and any turnover sold outside this hub that counts
towards the same threshold. It models what registration does to margin — it is
not tax advice, and the panel says so.

The verdict is mirrored onto the dashboard as a notice once it's actionable
(`watch` or `act`), above the counted queues — a VAT deadline outranks anything
with a number next to it.

### Delivery — PowerBody's real rate card (`lib/pricing/delivery.ts`)

From their Dropshipping Guide (June 2026), ex VAT, priced by **weight and zone**:

| Zone | Service | Band | Price |
| --- | --- | --- | --- |
| UK mainland | Royal Mail Tracked 48 | 0–7kg | £3.25 |
| UK mainland | DPD Two Day | 0–1990g | £4.75 |
| UK mainland | DPD Two Day | 1990g–30kg | £5.17 |
| Highlands & Islands | Royal Mail Tracked 48 | 0–7kg | £4.49 |
| EU | UPS International | 0–20kg | €10.00 |

The cheapest service that can carry the weight is the one they use. Bands are
`(min, max]` so a weight on a boundary lands in exactly one. Where nothing can
carry it — over 7kg to the Highlands, which they simply don't list — the quote
reports `unavailableReason` rather than pricing it at zero.

Three things this encodes that the old placeholder model got wrong:

- **There is no free supplier shipping.** Their guide: "Next Day Delivery and
  Free Delivery are not available to Dropshippers." Our free-delivery offer to
  the member does not reach PowerBody; we absorb their charge on every order.
- **It is a fulfilment fee, not postage** — picking, packaging, invoice printing,
  labour, storage and shipping. That is why it is so large next to a £20 tub.
- **Zones are blended, not worst-cased.** `zone2SharePct` (default 4%) mixes
  mainland and Highlands into one honest number rather than overpricing the 96% —
  but only when pricing something nobody has bought yet. A real order has an
  address, so it gets the real zone (below).

### Our free-delivery offer is not their threshold

Two numbers that look comparable and are not, in different directions:

|  | Ours | PowerBody's |
| --- | --- | --- |
| Basis | Our **retail** prices, inc VAT | Their **wholesale** values, ex VAT |
| Figure | Free over £100 | Free over £300 (Zone 2 **wholesale** only) |
| Applies to us? | It's our promise, it costs us | **No** — dropshipping never gets free delivery |

`freeDeliveryImpact()` prices the promise, and returns it **rung by rung**
(`bands`) rather than as one number — the ladder has two paid rungs and the
interesting one is usually the middle: it collects something, but not enough.

On a small parcel costing us £7.80, the entry rung's £4.95 recovers most of it,
the £2.95 rung about a third, and at £100+ we collect nothing and pay the full
charge on **every** qualifying order. That last line is the cost of the promise,
and it is a marketing cost rather than a fulfilment one. What changed is where it
starts: the free line now sits at £100, which is where PowerBody's own price
steps down, instead of £60 — where we stopped collecting a full £40 of retail
before our cost moved at all.

### Zone from postcode, and where they won't go (`lib/pricing/zones.ts`)

The delivery page publishes the exact Zone 2 postcode list, so for a real order
there is no need to assume anything. `zoneForPostcode` handles the numbered
ranges properly — `PA20–49` and `PA60–78` are Zone 2 but `PA1` (Paisley) is
mainland, and a plain prefix match would get half of Scotland wrong.

More importantly it encodes what a UK dropshipping account **cannot serve at
all**: Northern Ireland (BT), Guernsey (GY), Jersey (JE), and anywhere outside
the UK. All of those are ordinary-looking UK addresses sitting in PowerBody's own
Zone 2 — nothing about "BT1 5GS" warns you the supplier will refuse it. The
review queue flags them in red and counts them as blocked so nobody bulk-approves
one, and the dashboard lists them first. The Isle of Man (IM) is Zone 2 and
allowed — it's on the expensive list, not the banned one.

Because the charge is weight-banded, **`CatalogueProduct.weightGrams` is
load-bearing** — it also feeds PowerBody's `createOrder`, which requires a
weight. Readiness warns on mock data and **fails when live**. Products added from
the feed carry it; the mock fixtures parse it from the pack size in the name.

### The account minimum

PowerBody require **£1,000 of wholesale spend a month** (2 months' grace) to keep
a dropshipping account open, and suggest aiming for a £35 average order. Losing
the account is a bigger problem than any single price, so the model tab shows how
many orders a month that works out to at our current average price and cost
ratio.

### The Good price

`lib/pricing/good-price.ts` sits on the waterfall and prices for the **least
profitable path a member can take**:

1. The **biggest bundle's** subscribe-&-save rate (`worstCaseSubscriptionRate`).
2. The **average first-month discount** — the blended figure actually given away,
   not the headline 50% scratch card almost nobody wins.
3. **Cancelling at the earliest point** (`minSubscriptionMonths`).
4. **We carry the delivery.**

It reports the **spread**, not one number: bought once / typical subscriber /
worst case, side by side. One worst-case figure tells you whether a price is
safe; three tell you what you are pricing into.

Prices round **up** to the penny — rounding a floor down puts you under it.

### Pricing one product by hand

Every shelf price is computed — `listPriceFor`: what PowerBody charge us × the
markup, rounded down to .99 — and that is the policy for a catalogue nobody can
price product by product. It is not always right for the one product in front of
you: a line every customer can price-check in ten seconds, a loss leader, a cost
that jumped between orders.

The product's own page (`/founderhub/products/item/[id]`, section **Flavours,
sizes & prices**) is where that exception is made. Open a SKU and its editor
shows what PowerBody charge us, their RRP, what the rule makes of that cost, and
a box for our own price.

- The price is set **per SKU**, and the product's `basePrice` follows only its
  **master** — a flavour nobody opens on does not reprice the card.
- A price typed here is written as `priceSource: 'founder'` on the variant,
  which is what makes **every supplier pull leave it alone, including a forced
  one**. An override a sweep can undo is not an override.
- **Use the rule price** is the way back: it re-computes from the supplier cost
  and drops the mark. It is refused when nothing knows the cost, because there
  is then no rule price to return to — pull from PowerBody first.
- A price below what we pay is flagged where it is set, not discovered later in
  the margin report.

The rules are in `lib/catalogue/price.ts` (pure), the write is
`POST /api/portal/products/price`, and the editor is the SKU editor in
`components/portal/product/VariantsSection.tsx`.

---

## 3. Nothing reaches the supplier unreviewed

We do not ask PowerBody for anything until a founder has confirmed it. This is a
business rule enforced in the orders domain, not an accident of nothing calling
the code yet — so adding a cron or a webhook later cannot quietly start
dropshipping.

Every order carries `review: { state, by, at, note }`:

| State | Meaning |
| --- | --- |
| `pending` | Paid, waiting on a founder. The default, and what an order written before the queue existed reads as. |
| `approved` | Confirmed. Only now may `submitOrderToSupplier` run. |
| `held` | Parked deliberately (an address query, a stock doubt). |
| `rejected` | Will not be fulfilled as it stands. **Does not** refund or cancel — money is a separate decision. |

`/founderhub/commerce/queue` groups everything paid-but-unsent by the day it was
raised, with separate views for **one-off** and **subscription** renewals,
because the questions differ: "is this address real?" versus "has anything on
this plan gone out of stock?". It flags orders that could not be dropshipped as
they stand (no supplier SKU, no delivery address), supports bulk approve / hold /
reject, and sends only what has been approved.

Opening a single order and pressing **Confirm & send to PowerBody** approves and
sends in one step — a founder looking at the order *is* the human confirmation
the gate exists to demand. The gate itself stays.

---

## 4. The dashboard

`/founderhub` is ordered by what a founder can act on:

1. **Needs you** — orders to review, approved orders to send, product changes on
   live subscriptions, subscriptions needing attention, products not
   launch-ready, orders that failed to reach the supplier. Sorted biggest first,
   each linking to where you'd act.
2. **Orders** — raised today, awaiting review, ready to send, with the supplier.
3. **This month** — revenue, goods, the delivery we carry, gross profit, plus
   rolling 24-hour and 7-day windows.
4. **Subscriptions** — active members, MRR, per-member average.
5. **Where people fall off** — the quiz funnel.

### How the money is counted

`lib/portal/dashboard.ts` reconciles rather than flatters:

- **Revenue** counts orders that were paid for and not given back (refunded and
  cancelled orders are reported separately, not netted silently). The till total
  and the **net-of-VAT** figure are both reported — VAT is collected, not earned.
- **Cost** counts goods, the weight-banded delivery we carry (less whatever the
  member paid for postage, net of its own VAT), and card fees.
- **Margin is measured on net revenue**, so neither VAT nor an uncosted order can
  inflate it.
- An order whose supplier cost we don't fully know **counts towards revenue but
  is left out of the margin**, and the count of such orders is shown. A margin
  computed over half a catalogue is worse than no margin at all.

### The quiz funnel

`/api/analytics` now **keeps** events in `analytics_events` (migration v8)
alongside the structured log line, so the funnel is computed from our own data
with no third party. Anonymous by construction: a per-visit session id, no user
id, no IP, no cookie.

`lib/analytics/funnel.ts` counts **sessions, not events** — someone who
backtracks and re-answers fires three step-views, and counting events would make
the confusing question look popular. Step order comes from the events themselves
(median reported index) rather than a fixed ladder, because the quiz branches by
track, drinks mode and the deep dive, and a fixed ladder would show phantom
drop-off wherever a cohort legitimately skipped a step.

The funnel's bottom half (checkout, purchase) only counts sessions that started
the quiz — `checkout_start` and `purchase` are shop events too, and a shop-only
sale used to be reported as a quiz conversion. Event reads keep the **newest**
rows under their cap; they used to keep the oldest, so a busy window described
its first few days and ignored the rest.

### Analytics (`/founderhub/analytics`)

The full picture behind the dashboard's funnel: visits, landing-page views,
quiz starts and finishes, purchases and revenue over 24 hours / 7 / 30 / 90
days / all time, each against the period before; the funnel from landing page
to purchase; the quiz question by question, per quiz version; time to finish;
and breakdowns by age band, sex, track, goal, device, OS, browser (in-app
browsers named), channel, source, campaign or partner code, country, first page,
day of week and hour. A "Show only" filter narrows every figure on the page to
one group; the founders' own visits are left out unless ticked in.

The page is a tab per question, under the one row of controls; the tab, the
plotted figure and the controls are all in the URL (`?tab=`, `?plot=`), so a
view can be bookmarked or sent:

- **Overview**: the headline figures are buttons; the one picked is the one
  plotted over time (the time-to-finish figure opens Quiz time instead). Under
  the chart, "Worth a look" says where the biggest drop is and how the email
  test stands, each with a button to its tab.
- **Drop-off**: the funnel, shown as "Still with us" (share of everyone who
  landed) or "Lost at each step"; then the quiz question by question, and the
  question the people who left were on.
- **Quiz time**: how long finishing takes, as figures and a spread.
- **People**: the breakdowns, a group at a time (who, devices, where from,
  when), on the measure picked: share, started, finished or bought. On a rate,
  each bar has a line at everyone's rate, and each row says how far above or
  below it is, in points; a row from under 10 visits says it is too few to read
  much into.
- **Tests**: each running test's two groups side by side, a step at a time,
  "Still with us" or "Lost at each step", with the gap between them in points.
  The email test (Settings → The quiz) runs from reaching the stack through
  giving an email, seeing the stack and checkout to ordering, then what each
  group brought in: orders, money per visit, and orders placed later under an
  address given at the gate. The quiz versions show the same way, from starting
  the quiz to buying, once both have visitors. The groups count the same visits
  as the rest of the page; the addresses given and the later orders count
  people, so the filters don't narrow those. A note says when either group is
  under 100 visits and a few either way would swing it.

How it is kept:

- **`page_view`** (`components/analytics/PageViews.tsx`, root layout) is the top
  of every funnel. It is not sent from the hubs, `/quizv2` or `/styleguide`.
  Other events are: the consult's events from `/quizv2` are recorded like any
  other, and the visit is flagged `internal` because it is a signed-in founder's.
  The consult and quiz funnels in Settings → Quiz leave `internal` visits out.
- **Visit context** (`lib/analytics/visit.ts`): the first page of a visit
  records the referring host, `utm_*`, a partner `?ref=` and which ad platform
  tagged the link, and every beacon carries it. The server adds device/OS/
  browser buckets from the user agent and the country from
  `x-vercel-ip-country`; neither the user agent nor the IP is stored. Crawlers
  and headless browsers are dropped. A browser signed in to the hub marks its
  visit `internal`.
- **`quiz_profile`** carries the age band and sex from the "about you" screen
  (both quiz arms and the consult). Never weight, never health answers.
- **`analytics_sessions`** (migration v25, `lib/analytics/sessions.ts`): each
  event folds into one row per visit as it is written, so the page reads one
  narrow row per visit instead of every event. Visits from before the table
  existed are rebuilt from their events on first load (resumable, leased so two
  tabs cannot double-count); their device and source show as "Not recorded".
- **`lib/analytics/report.ts`** builds every figure from those rows. A visit
  belongs to the period it began in and counts at the furthest stage it reached,
  so the trend adds up to the totals and the funnel only ever narrows. Days are
  London days.

---

## 5. The Top 25

`/founderhub/products/top-25` holds an **ordered roster** of up to 25 products — the
ones the quiz reaches for first.

Held as one list rather than as a number on each product, because "which
products should the quiz recommend?" is one decision about the range, not
twenty-five separate ones. As a per-product field it drifts: two things creep to
priority 10, nobody remembers why, and the shortlist stops being a shortlist.
With 25 places, adding something means taking something out, and the order is
visible on one screen.

The roster **does not restrict the catalogue.** Everything is still in the shop
and still swappable in a built stack. It stamps `topRank` onto products in
`catalogue/resolve.ts`, and `scoreProduct` adds
`topProductBase − (rank − 1) × topProductStep`, so #1 edges out #25 while every
rostered product beats an unrostered equivalent. The boost is deliberately
smaller than a goal match: it is a preference between products that could both
serve the user, never a reason to recommend the wrong thing. Nothing off the
roster is penalised, so an empty roster (the default) leaves scoring exactly as
it was.

Being on the roster is a promise that the product's data is maintained, so the
screen shows that promise kept or broken: readiness, cost, and margin against
the Good-price model, per entry.

---

## 6. Founder codes — buying from our own shop

`/founderhub/settings/codes` issues three kinds of code, for the three things we
actually want to do with our own storefront. All of them are **single-use** and
**expire 24 hours** after they are made.

| Kind | Prefix | Goods | Delivery | Minimum order |
| --- | --- | --- | --- | --- |
| Everything free | `FH-FREE-…` | £0.00 | £0.00 | waived |
| Cost price | `FH-COST-…` | what PowerBody charge us | what PowerBody charge us | waived |
| Below the minimum | `FH-MIN-…` | normal | normal | waived |

### Why cost price moves delivery *upwards*

The two halves move in opposite directions, and that is the point. Goods drop
from the shelf price to `unitCostOf` — and, when PowerBody charge us VAT, **up
again by the VAT we cannot reclaim**, because while `vat.registered` is false
that VAT is money that genuinely leaves the account (`costFromSupplierPrice`). A
"cost price" that ignored it would still lose us a fifth of the goods. With
"PowerBody charge us VAT" off — as shipped — there is none, and cost price is
their ex-VAT figure.

Delivery goes the other way. Our customer ladder is free over £100 and
subsidised below it; PowerBody charge us £3.25–£5.17 a parcel with **no
dropshipper free-shipping band at all**. Selling the goods at cost and shipping
them on our own promotional postage would put the loss straight back in the line
below, so a cost-price order ships at `quoteDelivery(...).supplierCost` — for
both zones, because Stripe fixes shipping options before a postcode exists.

A product with no recorded `cost` falls back to `defaultCostRatio`, so on those
lines "cost price" is the model's estimate rather than the invoice. The hub says
so where the code is issued.

### Cost price every month

A cost-price code also starts a monthly plan, from the shop, the quiz or a
bundle page. It must be used within its 24 hours; the plan it starts then stays
at cost for as long as it runs (`MemberSubscription.costPrice`, priced by
`lib/recharge/plan-terms`).

- **Everything on the plan is at cost,** including products added, swapped or
  put in a next box later, and the delivery line is what the parcel costs us.
- **Nothing else comes off:** no plan saving, partner or store code, first-month
  offer, free gift, thank-you gift or "try something new" price. The monthly
  minimum is waived.
- **It follows PowerBody's prices.** Every cost move is passed on without a
  founder deciding: a drop from the next payment, a rise after the usual notice.
- **Not covered:** the card fee on each payment, and the extra for a Highlands
  parcel (a recurring charge has one delivery price, so it is the mainland cost; the order queue flags the difference).
- **Going back from the payment page** doesn't burn it: the same member can start
  again with it inside the 24 hours, until the plan is paid for.
- **Cancelling ends it.** A new plan needs a new code.

### Why they are not partner codes

They live in their own domain (`lib/founder-codes`, migration v17) rather than
as a fourth `PartnerCode`. A partner code belongs to a counterparty, earns
commission, is redeemable on a first order only, and is never allowed under the
margin floor. These belong to us, earn nobody anything, and **set** prices
rather than discounting them — the floor is bypassed entirely, in both
directions: a free order cannot reach zero through `discountWithFloor` (which is
exactly what stops a partner's 100% doing the same), and a cost price would be
dragged *up* wherever the floor happened to sit above it.

Folding the two together would have meant the commission accrual, the
first-order rule and the margin floor each carrying an "unless it's a founder"
branch, and the one that got missed would be the expensive one. They do share
one thing deliberately: **the code box**. A code is a code to whoever is typing
it, so `/api/partner-code` answers for both and `/api/cart` takes both in the
same field.

### The fences

- **Single use, enforced by a claim rather than a counter.** `SqlEngine.run`
  reports no row count on either engine, so "increment if under the cap" cannot
  know whether it did. `founder_codes.claim_token` is written
  `WHERE claim_token IS NULL` and read back; two tabs racing the same 100%-off
  code both reach that line and exactly one of them wins. The claim is taken
  **before** the order is raised, and a checkout that fails afterwards releases
  it.
- **Free and minimum codes are for one-off orders only.** A code that made a *subscription* free would make
  every renewal free, long after the code expired — 24 hours means nothing
  against a recurring charge. `founderCodeWorksOn` refuses them on
  `subscription`, and refuses an unstated channel too (the opposite default to the partner codes,
  because the downside here is 100% off forever).
- **Typed, never inherited.** A partner's code is banked into a cookie for
  thirty days on purpose. A founder code is read only from what was typed at
  this checkout — a cookie that could silently make an order free weeks later,
  on somebody else's basket, is not worth building.
- **Rate-limited.** 40 bits of Crockford base32 is not guessable, but the box
  that checks it still has a per-IP brake (`guess-limit.ts`) so working through
  `FH-FREE-…` costs more than bandwidth. Per-instance and in-memory, with the
  same honest caveat as the hub's front door: a brake, not a lock.
- **Recorded at both ends.** The order carries `founderCode` and
  `founderCodeKind` plus an audit event; the code row carries the order that
  spent it and the founder who issued it. A £0.00 order in the financials is
  explained where it is read, rather than looking like a pricing fault.
- **Still reviewed.** Free to the buyer is not free to us. A founder order lands
  in the same queue as everything else — nothing reaches PowerBody unreviewed.

### The one path that books a paid order nobody paid for

Stripe cannot take £0.00; Checkout refuses a session under its minimum charge.
So a `free` code raises the order as **paid** directly and returns
`#founder-code` instead of a checkout URL. It is the only such path in the app,
and what authorises it is the claim above.

That order then reaches `/order/confirmation?order=…` with no `session_id`.
`resolveConfirmation` admits it on the **order's** evidence — carries a founder
code, is paid, never touched Stripe — never on the URL's, so `?order=` does not
become a way to read an ordinary order by id.

### The shop's minimum order, and where the code box went

`minOrderValue` is £15 and `/api/cart` has always enforced it server-side. Until
now the only way to discover that was to press **Checkout** and be refused — and
the code box that can waive it lived on the quiz and bundle screens only, so the
one journey where a small basket is normal was also the one with no way to say
anything about it.

The basket drawer now carries the box **whatever the basket is worth**, and
states the shortfall as a fact about the basket rather than as an error after a
failed attempt. Under a founder code the free-delivery progress bar stands down
— "£12 away from free delivery" describes a ladder that no longer applies — and
the drawer prices through the same `priceAtFounderTerms` the checkout bills
from, so the £0.00 on screen is the £0.00 on the card.

---

## 7. Products — one list, one page, one way in

Product management used to be a Catalogue list with an editor modal, a Dashboard
of cards with a separate per-product page, a Readiness list, a Review screen with
its own product view, and a PowerBody tab of seven stacked panels. Each showed
part of a product and each edited it its own way, so a founder could not tell
where to change what the shop shows — and an edit made on one screen could be
silently undone by another (see "Why edits used to vanish" below).

### The screens

| Screen | Route | Job |
| --- | --- | --- |
| **Products** | `/founderhub/products` | Every product — on sale, waiting for review, removed — with filters (Blocking, Warnings, …), search by name/brand/flavour/SKU/PowerBody id. Each row opens the product page. |
| **Product page** | `/founderhub/products/item/[id]` | Everything about one product, each field in exactly one place (below). |
| **Add products** | `/founderhub/products/add` | The guided way in from PowerBody (below). |
| **Review** | `/founderhub/products/review` | The queue of imports held out of the shop; combine, discard, approve the checked ones, or go through them one at a time on their product pages. |
| **Fix-ups** | `/founderhub/products/fix-ups` | Catalogue-wide passes: tidy descriptions, repair flavour names, fill SKU prices/servings/pictures, short names, suggested tags, the nightly supplier sync report. |

### The product page

One copy of the product on screen; every save answers with the product as it now
stands and replaces it (`components/portal/product/shared.tsx`).

| Section | Owns |
| --- | --- |
| Header | Status, Approve / Discard (pending), Remove / Restore (or Undo merge), View in shop. Remove names the Top 25 place, bundles and stacks that use it first. |
| Checks | Readiness, and for a pending product every machine-filled field with **Looks right**, grouped by the section that fixes it. |
| What the customer sees | The shop's own card and product page, inert. |
| Shop listing | Name (only here), short name, brand, category, picture, description, card copy, dietary tags, formats, stimulants, warnings. |
| Flavours, sizes & prices | Every SKU: name in the picker, size, servings, picture, our price / rule price / "was" price, cost, PowerBody id; master; naming helpers; servings per size; split; add a flavour; merge another product in. |
| Quiz & subscription | Slots, goals, swap group, how it is taken (Auto really clears), plan sizing, refill product, safety flags ("Not for"), actives, priorities. |
| Supplier | PowerBody id, cost, weight, VAT; **Pull from PowerBody** (streamed). PowerBody's RRP is shown for reference only. |

**Servings** live on each SKU. The product's `servings` is always its master
SKU's; the quiz section says which number the shelf shows and which sizes a plan.

**Merging and undoing it.** Merging brings another product's SKUs in as more
flavours. A source that never went on sale is discarded; one that was on sale is
removed, and can come back with **Undo merge** (on the merge card straight after,
or on its own page): its SKUs leave the target and it returns exactly as it was
(`product-actions.ts undoMerge`). A plain Restore is refused while another
product sells its SKUs, since the same tub would be listed twice.

### Adding products

PowerBody's spreadsheet has SKUs; every useful call wants their numeric product
id, and the only route from one to the other is their product list. So:

1. **The index** (Add products → PowerBody index) reads their whole list once,
   paced, and keeps SKU → id. Build it once, refresh weekly. With it, lookups
   are instant and a SKU missing from it really is not on the account.
2. **Look up** takes SKUs and ids in any mix. One quick pass answers everything
   an id is already held for (on our products, in the index), checked with one
   batch of calls. Anything left gets the id search (`lib/supplier/resolve-sku`),
   one code at a time with its progress shown.
3. Every outcome says what to do next (`lib/supplier/resolve-code.ts`):
   **not found yet** (search again — it carries on — or paste the id),
   **not on the account** (only from a complete index), **PowerBody refused**
   split into rate-limited (wait), DEMO sandbox (ask PowerBody), login (Settings →
   Supplier) and their own words. Nothing says "timed out" with no way forward.
4. Found products are added separately, as one product with flavours, or as
   flavours of an existing product. A SKU already on a product is never added
   twice; re-importing never takes a live product off sale (`importProducts`).

PowerBody's own catalogue CSV can be searched and ticked on the Add page; the
roster spreadsheet import is separate and refuses PowerBody's file.

### Why edits used to vanish, and the rules now

- **One write path.** Imported products are edited in their own record
  (`portal/store.ts editStoredProduct`). The old per-product *override* layer is
  folded in once (`catalogue/patch.ts foldOverride`, with a backup of the store
  taken first) — it had frozen copies of every SKU that hid later stock, price
  and split changes.
- **Safe writes.** Every product write is read-fresh / change / compare-and-set
  (`portal/persist.ts mutateJson`): two servers writing at once retry instead of
  dropping one edit, a store that cannot be read is never written over, and a
  failed write is reported, never shown as "Saved".
- **Patches.** `null` clears an optional field (back to Auto); SKUs in a patch are
  edits by id, never a replacement list; adding/moving SKUs is its own operation.
- **Per-SKU PowerBody ids** (`variant.supplierProductId`) are kept from every
  path, so stock checks, pulls and the nightly sync never search twice.
- **Subscriptions follow renames and moves.** A renamed, split or merged SKU
  records where it was (`variant.formerly`); renewals match by SKU, every label
  spelling, then that note (`catalogue/line-variant.ts`).

## 8. The offer — hero products and the free bonus

Settings → Offer (`components/portal/OfferSettings.tsx`, `lib/offer/*`), from the
Amp Consult and offer plan (`docs/amp-consult-offer-plan.md`, Phase 2). Both
switches are **off by default**. The results page reads them through
`GET /api/offer` (Phase 4), which never shows customers the free bonus until
the checkout can put it on the order (`BONUS_AT_CHECKOUT`, see below).

- **Hero products.** The core offer: one less obvious product per person. A
  product is put forward from its own page (Products → the product → **Hero**),
  and only takes effect once every check is recorded: legal to sell in GB, novel
  food status (not novel, or authorised), safety and contraindications reviewed,
  the wording it may carry (a register claim for its kind, verbatim, or none),
  who checked it and the date. Any one missing and it has no effect
  (`missingHeroChecks`). The Offer screen lists every product put forward and
  what it still lacks. Off, the core offer is today's top pick.
- **Free bonus.** The pool (founders add and remove products), the minimum stack
  subtotal, the margin floor (£ and %), first order only, which stacks qualify,
  and how it combines with a code. Each pool product shows its list price, what
  PowerBody charge us (VAT included when we pay it) and what three example
  stacks keep with and without it (`lib/offer/bonus-economics.ts`, the same
  `unitEconomics` waterfall as everything else). A proposed minimum and floor
  are worked out from those numbers: the bonus may cost at most half of what the
  smallest stack keeps.
- **Hero offer** (Pricing) is the old "Last-chance offer" section, renamed: it
  prices the single-product offer. The settings key is still `lastChance`.
- **Where it is kept.** One kv document, `portal:offer`, written through
  `mutateJson`. No schema change. Who saved a hero's checks and when are stamped
  from the signed-in founder.
- **Review pack.** The bonus terms are rows in `docs/consult-review-pack.csv`.
  Heroes are live data, so the Offer screen's **Download review rows** gives them,
  with the bonus terms as currently set, in the pack's own columns.

### How the hero and the bonus are chosen (Phase 3)

One module for both quizzes (`lib/offer/select.ts`), reached through an adapter
each (`stack-blueprint/offer.ts`, `consult/offer.ts`):

- **Hero:** the best-fitting approved hero that clears every one of the
  person's exclusions (the engine's own gates; for the consult, `consultGate`,
  the same function the engine ranks with) and meets at least one of their
  needs. None, or the switch off: the page keeps today's top pick. The hero
  goes first in every depth; one of its kind already in the stack gives up its
  place, and each consult tier keeps its size. Its reason names a goal only
  where the goal-to-claim map backs the claim it was approved to carry.
- **Bonus, per depth:** the best-fitting pool product that clears every
  exclusion, isn't in that depth, is in stock and leaves the order above the
  floor, on a depth that qualifies and meets the minimum. Ties go to the lower
  cost to us.
- **Before payment** `/api/cart` re-checks both against the settings and the
  catalogue as they are now (`lib/offer/server-check.ts`) and answers 409, with
  nothing charged, when either no longer stands.

### On the results page (Phase 4)

Both quizzes, one layout (`StackReviewPage`, `lib/offer/results.ts`):

- **Start here** (`CoreOfferCard`): the hero, or the top pick, with why it's
  theirs, its register claim verbatim or none, servings, cost per serving, how
  long it lasts, the delivered price and **Start with this**. Priced by the
  Hero offer settings; with no viable deal (or the deal already had in this
  browser) it is its ordinary delivered price through the ordinary checkout.
- **Or get the full stack**: the depth picker with the hero first in every
  depth. Depths with the bonus carry a "Gift" mark; under the row, "Comes with a
  free …" with why, "£X more for the full stack and a free …", the conditions
  and a link to the terms, or "Free … on stacks from £…".
- **The sticky bar** follows "Start here" until a depth is chosen.
- **The receipt** shows "Free: … · £0.00" ("Worth £…", its shop price). The
  bonus never changes the stack price, saving or delivery.
- **Codes:** whichever is worth more on this order, the code or the bonus
  (`codeOrBonus`); the receipt or the code box says which.
- **Terms:** `/legal/free-gift`, built from these settings (`lib/offer/terms.ts`),
  marked as a draft until the bonus is live.
- **At checkout** (`lib/offer/checkout-bonus.ts`, both `/api/cart` and the
  subscription finalize): re-checked before payment; a £0.00 "Free: …" line in
  Stripe (one-time, first invoice only, on a subscription; if Stripe ever
  refuses £0.00 lines the gift is named under the pay button instead); a £0.00
  order line flagged `bonus` with its cost, sent to PowerBody in the same
  parcel ("Free gift: …" on the slip); "Bonus" on the order page.
- **Codes at checkout:** a founder code or a starter always wins. A partner's
  code worth more refuses the gift (nothing charged); the gift worth more takes
  the code's discount off and the partner keeps the referral.
- **First order only:** checked by account and email before payment, and again
  when a guest pays (`markOrderPaid`): a repeat customer's gift comes off and
  they get one email. An earlier order to the same address alone doesn't count.
- **Kill switch:** `BONUS_AT_CHECKOUT` in `lib/offer/public.ts`. False hides
  the gift everywhere and refuses every claim, whatever the hub says.

## 9. Speed on real devices (Monitoring)

**Monitoring → Speed on real devices** shows what visitors' own browsers
measured (Amp Consult and offer plan, Phase 7.1): the three Core Web Vitals
(largest paint, response to a tap, layout shift) at the 75th percentile, by
device type, for the whole site or one part of it (consult, quiz, shop), over
the last 28 days; and, from browsers that report them, long animation frames
(over 50ms), the stutters a person sees in motion.

- The page measures itself a few seconds after it has loaded and gone idle
  (`RealUserMonitoring` → `lib/analytics/rum.ts`, with `web-vitals`), so it
  never slows the first scene. Two anonymous events, `web_vital` and
  `long_frames`; the server adds the device bucket from the user agent.
- Founder sessions are left out unless **Include founder sessions** is ticked.
  The consult is a third option on the quiz homepage by default (Settings →
  Quiz can switch it off, split it or make it the only door), so its figures
  include customers unless it has been switched off.
- Good is under 2.5s, 200ms and 0.1 (web.dev's thresholds); the badge is
  the p75's rating.

## 10. Member feedback

**Settings → Member feedback** (`components/portal/MemberFeedbackInbox.tsx`)
lists what members wrote on the hub's feedback page (`/myhub/feedback`, linked
from the hub's You tab as "Tell us what you think"), newest first.
Each message shows who sent it, where they were with us at the time (on a plan,
bought recently, hub closed, no order yet), the time, a **Reply** link that
opens an email to them, and **Delete**. Messages since the inbox was last
opened say **New**.

- One open text box, up to 2,000 characters; five messages a day per member.
- Kept in the key-value table, one row each (`member-feedback:<id>`, no schema
  change); in the member's data export; deleted with their account.
- Members are told before they send that the team sees their name and email.

## 11. Where each offer applies, and the nightly Stripe check

- **Settings → Offer** opens with a table of every offer against every way to
  buy (`lib/offer/rulebook.ts`): partner, store and founder codes, the basket
  saving, plan savings, the first-month discount, the free gift, member prices
  and the guarantee, across the shop (once and monthly), quiz and consult
  stacks (once and monthly) and the hub's top-up box. A test checks every cell
  against the code that enforces it.
- **Monitoring → health** has "Stripe agrees with our plans": the daily job
  compares every plan Stripe bills with its subscription (status, monthly,
  day) and lists any that disagree. It needs the daily job running
  (`CRON_SECRET`, `vercel.json`).

## 12. The member hub, for founders

Four tabs: **Today**, **Training** (the plan, progress and the trainer), **Stack**
(their products and orders) and **You**. The phases it was built in are in git.

**Setup** is four screens: goals in order, what they do now and any run they're
training for, their week, then the plan. Members can start on any day.

**The health questions** are a switch: Settings → Training, "Ask
the seven health questions" (`services.healthQuestions`, on to start with). On, a
member sees a list of seven before their first plan and says whether any apply;
if one does, they're asked to check with their GP first. Off, they see only the
health line. Check with the insurer before turning it off.

**What members can change themselves** (`lib/training/edit.ts`): swap, add,
remove and reorder exercises, set sets, reps and rest (1 to 8 sets, up to 120
reps), add their own exercises, activities and sessions, and move a session for
one week or every week. Two gym sessions a day at most. Everything that can be
dragged also moves from the keyboard or a menu. None of these go back to the
trainer. What does: a new plan, a rebuilt week, a programme and a new running
goal. What they type as a name is cleaned (`own-name.ts`) and never goes to AI.

**Today** (`lib/hub/my-today.ts`): they add their own daily things, hide a
product from the list and put it in their order. Hidden products stay in the guide.

**Reminders** (You → Reminders, `lib/push/members.ts`):
- Two switches, both off until the member turns them on: training days, and when
  the trainer replies. Members never hear about anything else this way.
- Training reminders go at 7:30 UTC (7:30 in winter, 8:30 in summer), only on a
  day with a session still to do, once a day, from `/api/cron/reminders`
  (`vercel.json`). It uses the same `CRON_SECRET` as the daily job.
- On an iPhone the hub has to be on the Home Screen first; the page says how.
  `public/myhub.webmanifest` is what makes it open like an app.
- A reply reminder says there's a reply, never what it says.
- Same signing key as the founders' alerts, separate lists: neither can reach
  the other. Turning it off on a phone removes that phone; deleting an account
  removes them all.

## Founder logins in the member hub

A founder login (`FOUNDER_n_*`) also works on the member hub's sign-in screen,
`/myhub`. It opens a member account on the same email, made the first time, and
that hub is open with no order (`lib/hub/founder.ts`). What shows in it is what's
switched on in Settings → Offer. The two hubs keep separate sign-ins, wrong
guesses share one limit, and nobody can sign up as a member with a founder's
address.
