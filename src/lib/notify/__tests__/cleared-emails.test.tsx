/**
 * Emails whose message has been cleared (the retention sweep, a deleted
 * account) keep their row. Reading one back used to give an email with no
 * subject, and the Founders Hub's email page crashed on it.
 */
import { fireEvent, render, screen } from '@testing-library/react'
import { getEngine } from '@/lib/db/engine'
import { getNotification, listNotifications, markSentManually, retryNotification, sendTestCopy } from '../outbox'
import { Outbox } from '@/components/portal/Outbox'

async function row(id: string, status: string, email: string | null, data: unknown) {
  const at = new Date(Date.now() - 200 * 86_400_000).toISOString()
  await (await getEngine()).run(
    `INSERT INTO notifications (id, user_id, email, template, dedupe_key, status, attempts, data, created_at, updated_at, sent_at)
     VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, email, 'order-confirmation', `k-${id}`, status, '1', JSON.stringify(data), at, at, status === 'sent' ? at : null],
  )
}

beforeAll(async () => {
  await row('old', 'sent', 'a@example.com', { pruned: true })
  await row('gone', 'sent', null, { erased: true })
  await row('gone-queued', 'queued', null, { erased: true })
})

it('reads a cleared email back from its columns, saying the message is gone', async () => {
  expect(await getNotification('old')).toMatchObject({ id: 'old', email: 'a@example.com', template: 'order-confirmation', status: 'sent', bodyRemoved: 'expired', rendered: { text: '' } })
  expect(await getNotification('gone')).toMatchObject({ email: '', bodyRemoved: 'erased' })
  expect((await listNotifications()).every((n) => typeof n.rendered.subject === 'string')).toBe(true)
})

it('never sends one, and never writes over the cleared row', async () => {
  await markSentManually('gone-queued')
  await retryNotification('gone-queued')
  expect((await sendTestCopy('gone-queued', 'x@example.com')).ok).toBe(false)
  const stored = await (await getEngine()).get<{ data: string; status: string }>('SELECT data, status FROM notifications WHERE id = ?', ['gone-queued'])
  expect(stored).toEqual({ data: JSON.stringify({ erased: true }), status: 'queued' })
})

it('the Member emails page lists them, and says why there is nothing to read', async () => {
  const notifications = await listNotifications()
  global.fetch = jest.fn(async () => ({ json: async () => ({ notifications, total: notifications.length }) })) as unknown as typeof fetch
  render(<Outbox />)
  expect(await screen.findByText('Nothing waiting')).toBeInTheDocument()
  expect(screen.getByText('Sent recently · 2')).toBeInTheDocument()
  expect(screen.getByText(/^Deleted account/)).toBeInTheDocument()
  fireEvent.click(screen.getByRole('tab', { name: 'Log' }))
  fireEvent.click(await screen.findByRole('button', { name: /to a@example\.com/ }))
  expect(screen.getByText(/only the record that it went is kept/)).toBeInTheDocument()
})
