/**
 * What `/api/hub/home` answers with: everything the member hub's home screen
 * shows, in one request. Types only, safe in the browser.
 */
import type { HubAccess } from './access'
import type { HubPlanView } from '@/lib/hub-plan/plan'
import type { Tip } from '@/lib/tips/library'
import type { OrderSummary, PlanSummary } from './summary'
import type { DayTimes, WeekPattern } from '@/lib/routine/week'

export interface TodayItem {
  productId: string
  title: string
  /** Its photo, for the light plate; null for none. */
  imageUrl: string | null
  /** "7:30am", or null for a moment with no time of its own. */
  time: string | null
  /** Minutes past midnight, for ordering; null when untimed. */
  minutes: number | null
  moment: string
  amount: string
  done: boolean
  /** Theirs: they added it. */
  mine?: boolean
}

export interface GuideProductLite {
  id: string
  /** Its kind (swap group), for the storing and mixing tips and questions. */
  kind: string | null
  short: string
  title: string
  type: string
  imageUrl: string | null
  time: string | null
  moment: string
  daysLabel: string
  amount: string
  serving: string | null
  /** About how many days of it are left, from when they last bought it; null when we can't say. */
  daysLeft: number | null
  claims: { text: string; condition: string | null }[]
  warnings: string[]
}

export interface HubHome {
  access: HubAccess
  firstName: string | null
  /** What the founders have switched on. */
  services: { training: boolean; deals: boolean; checkIns: boolean }
  /** Today's products and their own things, in their order, ticked off as they go; null while the hub's closed. */
  today: { date: string; items: TodayItem[]; hidden: TodayItem[] } | null
  guide: {
    token: string
    stackName: string | null
    products: GuideProductLite[]
    /** The day the guide is timed around; `assumed` when they never said (they can set it). */
    day: { wake: number; bed: number; trainAt: number | null; trainWeekdays: number[] | null; assumed: boolean; pattern: WeekPattern; week: DayTimes[] | null }
  } | null
  checkIn: { token: string; nextDue: string | null; due: boolean; answered: number; stopped: boolean } | null
  tips: Tip[]
  training: {
    hasPlan: boolean
    next: { title: string; day: number; summary: string } | null
    done: number
    planned: number
    /** Each session's day and whether it's done, for the week strip. */
    week: { day: number; done: boolean }[]
  } | null
  /** Ask your trainer, in short; null while it's off. */
  trainer: {
    name: string
    role: string
    photoUrl: string | null
    replyHours: number
    /** Answers since they last looked. */
    unread: number
    waiting: boolean
    /** Their last exchange, for the card: who spoke last and the start of it. */
    last: { from: 'member' | 'trainer'; text: string; at: string } | null
  } | null
  deals: { open: number; upcoming: number; next: { short: string; line: string; opensInDays: number } | null; best: { short: string; line: string; total: number } | null } | null
  orders: OrderSummary[]
  /** Their address, while it isn't proven theirs: orders bought with it as a guest stay hidden until it is (`email-proof`). */
  confirmEmail: string | null
  /** Their monthly plan, said plainly (`summary`), or null for none. */
  plan: PlanSummary | null
  /**
   * Today's training session. `workout`: it opens in workout mode (coaching
   * tools on, and it's strength). `first`: what it starts with, what they did
   * last time and what to aim for.
   */
  todaySession: {
    id: string
    title: string
    time: string | null
    minutes: number
    workout: boolean
    done: boolean
    first: { name: string; last: string | null; next: string | null } | null
  } | null
  /** The hub on its own, when they've joined; null otherwise. */
  membership: HubPlanView | null
  /** While the hub is on sale on its own and theirs isn't open: an offer to join (£ a month). Never automatic. */
  joinOffer: { monthly: number } | null
  /**
   * "Set up your hub" (`/myhub/welcome`): `due` while there's something to set
   * up and they haven't been through it, or said they'd do it themselves.
   */
  welcome: { due: boolean }
}
