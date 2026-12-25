/**
 * Today, the way they want it: things of their own to tick off ("2 litres of
 * water"), the order, and what they'd rather not see there. One document per
 * member. Hiding a product only takes it off this list: it stays in the guide.
 *
 * What they type is theirs: shown back to them, never sent to AI, and it goes
 * with their account (`lib/db/erasure`).
 */
import { kvDelete, kvGet, kvSet } from '@/lib/db/kv'
import { ownName } from '@/lib/training/own-name'
import { slug } from '@/lib/training/generate'
import type { TodayItem } from './home-types'

export interface MyToday {
  mine: { id: string; name: string }[]
  /** Ids in their order; anything not in it comes after. */
  order: string[]
  hidden: string[]
}

export const MAX_MINE = 20
export const MINE_MAX = 60
const MAX_IDS = 80
const EMPTY: MyToday = { mine: [], order: [], hidden: [] }
const key = (userId: string) => `my-today:${userId}`

export async function getMyToday(userId: string): Promise<MyToday> {
  return { ...EMPTY, ...((await kvGet<MyToday>(key(userId))) ?? {}) }
}

export const deleteMyToday = (userId: string) => kvDelete(key(userId))

export type TodayChange = { action: 'add'; name: unknown } | { action: 'remove'; id: unknown } | { action: 'arrange'; order?: unknown; hidden?: unknown }

const ids = (raw: unknown): string[] | null =>
  Array.isArray(raw) && raw.length <= MAX_IDS && raw.every((x) => typeof x === 'string' && x.length > 0 && x.length <= 80) ? [...new Set(raw as string[])] : null

/** One change; null when it isn't one. The same name twice is the same thing. */
export function changeMyToday(was: MyToday, c: TodayChange): MyToday | null {
  if (c.action === 'add') {
    const name = ownName(c.name, MINE_MAX)
    if (!name) return null
    const id = `my-${slug(name)}`
    if (was.mine.some((m) => m.id === id)) return was
    return was.mine.length >= MAX_MINE ? null : { ...was, mine: [...was.mine, { id, name }] }
  }
  if (c.action === 'remove') {
    if (!was.mine.some((m) => m.id === c.id)) return null
    return { ...was, mine: was.mine.filter((m) => m.id !== c.id), order: was.order.filter((id) => id !== c.id) }
  }
  if (c.action === 'arrange') {
    const order = c.order === undefined ? was.order : ids(c.order)
    const hidden = c.hidden === undefined ? was.hidden : ids(c.hidden)
    return order && hidden ? { ...was, order, hidden } : null
  }
  return null
}

export async function saveMyToday(userId: string, next: MyToday): Promise<void> {
  await kvSet<MyToday>(key(userId), next)
}

/** Their list: what the guide has today and their own, in their order, with the hidden ones apart. */
export function arrangeToday(guide: TodayItem[], my: MyToday, done: readonly string[]): { items: TodayItem[]; hidden: TodayItem[] } {
  const mine = my.mine.map((m): TodayItem => ({ productId: m.id, title: m.name, imageUrl: null, time: null, minutes: null, moment: '', amount: '', done: done.includes(m.id), mine: true }))
  const place = (id: string) => (my.order.includes(id) ? my.order.indexOf(id) : my.order.length)
  const all = [...guide, ...mine].map((item, n) => ({ item, n })).sort((a, b) => place(a.item.productId) - place(b.item.productId) || a.n - b.n).map((x) => x.item)
  return { items: all.filter((i) => !my.hidden.includes(i.productId)), hidden: all.filter((i) => my.hidden.includes(i.productId)) }
}
