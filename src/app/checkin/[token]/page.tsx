import type { Metadata } from 'next'
import { PlainPage } from '@/components/hub/PlainPage'
import { Card } from '@/components/system'
import { CheckInForm } from '@/components/checkin/CheckInForm'
import { getCheckIns } from '@/lib/checkin/store'
import { getGuide } from '@/lib/guide/store'
import { checkInView } from '@/lib/checkin/view'
import { CHECKIN_COPY } from '@/lib/checkin/copy'

/**
 * Amp's check-in for one box (Option 2), from the link in each check-in email.
 * `?stop=1` is the email's "Stop these check-ins": it asks, then stops.
 */
export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Check in · CHRGD',
  robots: { index: false, follow: false },
}

type Props = { params: Promise<{ token: string }>; searchParams: Promise<{ stop?: string }> }

export default async function CheckInPage({ params, searchParams }: Props) {
  const [{ token }, { stop }] = await Promise.all([params, searchParams])
  const [record, guide] = await Promise.all([getCheckIns(token), getGuide(token)])
  return (
    <PlainPage>
      {record && guide ? (
        <CheckInForm initial={checkInView(record, guide)} stopAsked={stop === '1'} />
      ) : (
        <Card padding="roomy">
          <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-body)' }}>{CHECKIN_COPY.notFound}</p>
        </Card>
      )}
    </PlainPage>
  )
}
