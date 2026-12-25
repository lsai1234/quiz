import { arrangeToday, changeMyToday, MAX_MINE, type MyToday } from '../my-today'
import type { TodayItem } from '../home-types'

const none: MyToday = { mine: [], order: [], hidden: [] }
const item = (productId: string): TodayItem => ({ productId, title: productId, imageUrl: null, time: '7am', minutes: 420, moment: '', amount: '', done: false })

describe('their own Today', () => {
  it('keeps what they type, once, made safe, and up to a limit', () => {
    const a = changeMyToday(none, { action: 'add', name: ' 2 litres\nof <b>water ' })!
    expect(a.mine).toEqual([{ id: 'my-2-litres-of-b-water', name: '2 litres of b water' }])
    expect(changeMyToday(a, { action: 'add', name: '2 Litres of b WATER' })).toBe(a)
    for (const name of ['', '<>', 4]) expect(changeMyToday(none, { action: 'add', name })).toBeNull()
    const full = { ...none, mine: Array.from({ length: MAX_MINE }, (_, i) => ({ id: `my-${i}`, name: String(i) })) }
    expect(changeMyToday(full, { action: 'add', name: 'one more' })).toBeNull()
  })

  it('orders, hides and brings back, with anything new at the end', () => {
    let my = changeMyToday(none, { action: 'add', name: 'Walk' })!
    my = changeMyToday(my, { action: 'arrange', order: ['my-walk', 'b'], hidden: ['a'] })!
    const { items, hidden } = arrangeToday([item('a'), item('b'), item('c')], my, ['my-walk'])
    expect(items.map((i) => [i.productId, i.done])).toEqual([['my-walk', true], ['b', false], ['c', false]])
    expect(hidden.map((i) => i.productId)).toEqual(['a'])
    expect(changeMyToday(my, { action: 'arrange', hidden: 'a' })).toBeNull()
    expect(changeMyToday(my, { action: 'remove', id: 'b' })).toBeNull()
    expect(changeMyToday(my, { action: 'remove', id: 'my-walk' })).toMatchObject({ mine: [], order: ['b'] })
  })
})
